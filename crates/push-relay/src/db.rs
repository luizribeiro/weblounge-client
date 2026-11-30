use std::{
    fs::OpenOptions,
    path::{Path, PathBuf},
    sync::Arc,
};

use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rusqlite::{
    Connection, OptionalExtension, ToSql, Transaction, TransactionBehavior, params,
    params_from_iter,
};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use tokio::sync::Semaphore;

use crate::{
    Error, Result,
    target::{PushTarget, target_assignments, target_insert_list, target_select_list},
};

#[cfg(feature = "push-e2e")]
use serde::Serialize;

const MAX_DEVICES_PER_ACCOUNT: u32 = 20;
const MAX_ROUTES_PER_DEVICE: u32 = 25;
const MAX_HELD_PUSHES_PER_ACCOUNT: u32 = 1000;
const DEAD_ENDPOINT_BATCH_SIZE: u32 = 5;
const SCHEMA_VERSION: u32 = 6;
const SINGLE_PLATFORM_SCHEMA_VERSION: u32 = 5;
const PROBING_ROUTE_TTL_SECONDS: i64 = 5 * 60;
const MAX_CONCURRENT_DATABASE_TASKS: usize = 8;

#[derive(Clone)]
pub(crate) struct DeviceCredentials {
    pub id: String,
    pub secret: String,
}

impl std::fmt::Debug for DeviceCredentials {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("DeviceCredentials")
            .field("id", &self.id)
            .field("secret", &"[redacted]")
            .finish()
    }
}

#[derive(Clone, Debug)]
pub(crate) struct RouteCredentials {
    pub id: String,
    pub created: bool,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) enum Activation {
    Activated { superseded: Vec<String> },
    ProbeExpired,
}

#[derive(Clone, Debug)]
pub(crate) enum Route {
    Probing,
    Active {
        device_id: String,
        account: String,
        home_vapid: Vec<u8>,
        target: PushTarget,
    },
}

struct StoredRoute {
    state: String,
    device_id: String,
    account: String,
    home_vapid: Vec<u8>,
    target: PushTarget,
    created_at: i64,
}

#[derive(Clone, Debug)]
pub(crate) struct HeldPush {
    pub id: i64,
    pub device_id: String,
    pub route_id: String,
    pub target: PushTarget,
    pub body: Vec<u8>,
    pub ttl: u32,
    pub urgency: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct DuplicateActiveRoutes {
    pub device_id: String,
    pub route_count: u32,
}

#[cfg(feature = "push-e2e")]
#[derive(Debug, Serialize)]
pub(crate) struct TestDeviceState {
    pub id: String,
    pub probing: u32,
    pub active: u32,
    pub dead: u32,
    pub leases: u32,
    pub held: u32,
}

/// A small SQLite state store. Connections are short-lived and run off the async executor.
#[derive(Clone, Debug)]
pub struct Database {
    path: Arc<PathBuf>,
    tasks: Arc<Semaphore>,
}

impl Database {
    /// Opens the database and applies the slice-one schema.
    ///
    /// # Errors
    ///
    /// Returns an error if SQLite cannot open or migrate the state file.
    pub async fn open(path: PathBuf) -> Result<Self> {
        let database = Self {
            path: Arc::new(path),
            tasks: Arc::new(Semaphore::new(MAX_CONCURRENT_DATABASE_TASKS)),
        };
        let schema_path = Arc::clone(&database.path);
        database
            .spawn(move || -> Result<()> {
                secure_database_file(&schema_path)?;
                let connection = connect(&schema_path)?;
                let journal_mode =
                    connection.query_row("PRAGMA journal_mode = WAL", [], |row| {
                        row.get::<_, String>(0)
                    })?;
                if journal_mode != "wal" {
                    return Err(Error::Config("SQLite WAL mode is unavailable".to_owned()));
                }
                let schema_version =
                    connection
                        .pragma_query_value(None, "user_version", |row| row.get::<_, u32>(0))?;
                migrate_schema(&connection, schema_version)?;
                Ok(())
            })
            .await??;
        Ok(database)
    }

    async fn spawn<T, F>(&self, operation: F) -> Result<Result<T>>
    where
        T: Send + 'static,
        F: FnOnce() -> Result<T> + Send + 'static,
    {
        let permit = Arc::clone(&self.tasks)
            .acquire_owned()
            .await
            .map_err(|_| Error::Config("database task limiter closed unexpectedly".to_owned()))?;
        let result = tokio::task::spawn_blocking(move || {
            let _permit = permit;
            operation()
        })
        .await?;
        Ok(result)
    }

    pub(crate) async fn health(&self) -> Result<Vec<DuplicateActiveRoutes>> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Vec<DuplicateActiveRoutes>> {
            let connection = connect(&path)?;
            let mut statement = connection.prepare(
                "SELECT device_id, COUNT(*) FROM routes
                 WHERE state = 'active'
                 GROUP BY device_id HAVING COUNT(*) > 1
                 ORDER BY device_id",
            )?;
            statement
                .query_map([], |row| {
                    Ok(DuplicateActiveRoutes {
                        device_id: row.get(0)?,
                        route_count: row.get(1)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(Into::into)
        })
        .await?
    }

    #[cfg(feature = "push-e2e")]
    pub(crate) async fn test_device_states(&self) -> Result<Vec<TestDeviceState>> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Vec<TestDeviceState>> {
            let connection = connect(&path)?;
            let mut statement = connection.prepare(
                "SELECT devices.id,
                        COALESCE(SUM(routes.state = 'probing'), 0),
                        COALESCE(SUM(routes.state = 'active'), 0),
                        COALESCE(SUM(routes.state = 'dead'), 0),
                        (SELECT COUNT(*) FROM leases WHERE leases.device_id = devices.id),
                        (SELECT COUNT(*) FROM held_pushes
                         JOIN routes AS held_routes ON held_routes.id = held_pushes.route_id
                         WHERE held_routes.device_id = devices.id)
                 FROM devices LEFT JOIN routes ON routes.device_id = devices.id
                 GROUP BY devices.id ORDER BY devices.id",
            )?;
            statement
                .query_map([], |row| {
                    Ok(TestDeviceState {
                        id: row.get(0)?,
                        probing: row.get(1)?,
                        active: row.get(2)?,
                        dead: row.get(3)?,
                        leases: row.get(4)?,
                        held: row.get(5)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(Into::into)
        })
        .await?
    }

    #[cfg(feature = "push-e2e")]
    pub(crate) async fn test_expire_leases(&self) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            connect(&path)?.execute("UPDATE leases SET expires_at = 0", [])?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn create_device(
        &self,
        account: String,
        target: PushTarget,
    ) -> Result<DeviceCredentials> {
        let credentials = DeviceCredentials {
            id: random_token()?,
            secret: random_token()?,
        };
        let stored = credentials.clone();
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            retire_devices_for_address(&transaction, &target, None)?;
            let device_count = transaction.query_row(
                "SELECT COUNT(*) FROM devices WHERE account = ?1",
                [&account],
                |row| row.get::<_, u32>(0),
            )?;
            if device_count >= MAX_DEVICES_PER_ACCOUNT {
                return Err(Error::Capacity);
            }
            let (columns, placeholders) = target_insert_list(4);
            let hash = secret_hash(&stored.secret);
            let values = target.values();
            let mut parameters: Vec<&dyn ToSql> = vec![&stored.id, &account, &hash];
            parameters.extend(values.iter().map(|value| value as &dyn ToSql));
            transaction.execute(
                &format!(
                    "INSERT INTO devices (id, account, secret_hash, {columns})
                     VALUES (?1, ?2, ?3, {placeholders})"
                ),
                params_from_iter(parameters),
            )?;
            transaction.commit()?;
            Ok(())
        })
        .await??;
        Ok(credentials)
    }

    pub(crate) async fn update_target(
        &self,
        device_id: String,
        secret: String,
        target: PushTarget,
    ) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            retire_devices_for_address(&transaction, &target, Some(&device_id))?;
            let values = target.values();
            let mut parameters: Vec<&dyn ToSql> = vec![&device_id];
            parameters.extend(values.iter().map(|value| value as &dyn ToSql));
            transaction.execute(
                &format!("UPDATE devices SET {} WHERE id = ?1", target_assignments(2)),
                params_from_iter(parameters),
            )?;
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn delete_device(&self, device_id: String, secret: String) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            retire_device(&transaction, &device_id)?;
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn ensure_route(
        &self,
        device_id: String,
        secret: String,
        home_vapid: Vec<u8>,
        my_route_id: Option<String>,
    ) -> Result<RouteCredentials> {
        let new_route_id = random_token()?;
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<RouteCredentials> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            expire_probing_routes(&transaction, unix_seconds())?;
            if let Some(route_id) = my_route_id {
                let owned = transaction.query_row(
                    "SELECT EXISTS(
                       SELECT 1 FROM routes
                       WHERE id = ?1 AND device_id = ?2 AND home_vapid = ?3
                         AND state IN ('probing', 'active')
                     )",
                    params![route_id, device_id, home_vapid],
                    |row| row.get::<_, bool>(0),
                )?;
                if owned {
                    retire_home_routes_except(&transaction, &device_id, &home_vapid, &route_id)?;
                    transaction.commit()?;
                    return Ok(RouteCredentials {
                        id: route_id,
                        created: false,
                    });
                }
            }
            retire_home_routes(&transaction, &device_id, &home_vapid)?;
            let route_count = transaction.query_row(
                "SELECT COUNT(*) FROM routes WHERE device_id = ?1",
                [&device_id],
                |row| row.get::<_, u32>(0),
            )?;
            if route_count >= MAX_ROUTES_PER_DEVICE {
                return Err(Error::Capacity);
            }
            transaction.execute(
                "INSERT INTO routes (id, device_id, state, home_vapid)
                 VALUES (?1, ?2, 'probing', ?3)",
                params![new_route_id, device_id, home_vapid],
            )?;
            transaction.commit()?;
            Ok(RouteCredentials {
                id: new_route_id,
                created: true,
            })
        })
        .await?
    }

    pub(crate) async fn activate_route(
        &self,
        route_id: String,
        secret: String,
    ) -> Result<Activation> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Activation> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let (device_id, state, home_vapid) = transaction
                .query_row(
                    "SELECT device_id, state, home_vapid
                     FROM routes WHERE id = ?1 AND state != 'dead'",
                    [&route_id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, String>(1)?,
                            row.get::<_, Vec<u8>>(2)?,
                        ))
                    },
                )
                .optional()?
                .ok_or(Error::NotFound)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            if state == "active" {
                transaction.commit()?;
                return Ok(Activation::Activated {
                    superseded: Vec::new(),
                });
            }
            if state != "probing" {
                return Err(Error::NotFound);
            }
            if expire_probing_route(&transaction, &route_id, unix_seconds())? {
                transaction.commit()?;
                return Ok(Activation::ProbeExpired);
            }
            let superseded = {
                let mut statement = transaction.prepare(
                    "SELECT id FROM routes
                     WHERE device_id = ?1 AND home_vapid = ?2 AND id != ?3 AND state != 'dead'
                     ORDER BY id",
                )?;
                statement
                    .query_map(params![device_id, home_vapid, route_id], |row| row.get(0))?
                    .collect::<rusqlite::Result<Vec<String>>>()?
            };
            for superseded_route in &superseded {
                retire_route(&transaction, superseded_route)?;
            }
            transaction.execute(
                "UPDATE routes SET state = 'active' WHERE id = ?1 AND state = 'probing'",
                [&route_id],
            )?;
            transaction.commit()?;
            Ok(Activation::Activated { superseded })
        })
        .await?
    }

    pub(crate) async fn delete_route(&self, route_id: String, secret: String) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let device_id = route_device(&transaction, &route_id)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            retire_route(&transaction, &route_id)?;
            gc_device_if_empty(&transaction, &device_id)?;
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn route(&self, route_id: String) -> Result<Route> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Route> {
            let mut connection = connect(&path)?;
            let now = unix_seconds();
            let mut stored = load_route(&connection, &route_id)?;
            if stored
                .as_ref()
                .is_some_and(|route| probing_route_expired(route, now))
            {
                let transaction =
                    connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
                let expired = expire_probing_route(&transaction, &route_id, now)?;
                transaction.commit()?;
                if expired {
                    return Err(Error::NotFound);
                }
                stored = load_route(&connection, &route_id)?;
            }
            classify_route(stored)
        })
        .await?
    }

    pub(crate) async fn retire_expired_probes(&self) -> Result<Vec<String>> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Vec<String>> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let expired = expire_probing_routes(&transaction, unix_seconds())?;
            transaction.commit()?;
            Ok(expired)
        })
        .await?
    }

    pub(crate) async fn mark_device_dead(&self, device_id: String) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            retire_device(&transaction, &device_id)?;
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn dead_endpoints(
        &self,
        device_id: String,
        secret: String,
        home_vapid: Vec<u8>,
    ) -> Result<Vec<String>> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Vec<String>> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            let account = device_account(&transaction, &device_id)?;
            let endpoints = {
                let mut statement = transaction.prepare(
                    "SELECT route_id FROM dead_endpoints
                     WHERE account = ?1 AND home_vapid = ?2
                     ORDER BY retired_at, route_id LIMIT ?3",
                )?;
                statement
                    .query_map(
                        params![account, home_vapid, DEAD_ENDPOINT_BATCH_SIZE],
                        |row| row.get(0),
                    )?
                    .collect::<rusqlite::Result<Vec<String>>>()?
            };
            transaction.commit()?;
            Ok(endpoints)
        })
        .await?
    }

    pub(crate) async fn acknowledge_dead_endpoints(
        &self,
        device_id: String,
        secret: String,
        home_vapid: Vec<u8>,
        route_ids: Vec<String>,
    ) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            let account = device_account(&transaction, &device_id)?;
            for route_id in route_ids {
                transaction.execute(
                    "DELETE FROM dead_endpoints
                     WHERE route_id = ?1 AND account = ?2 AND home_vapid = ?3",
                    params![route_id, account, home_vapid],
                )?;
            }
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn renew_lease(
        &self,
        device_id: String,
        secret: String,
        tab_id: String,
        now: i64,
        expires_at: i64,
    ) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            authenticate_device(&transaction, &device_id, &secret)?;
            let account = device_account(&transaction, &device_id)?;
            transaction.execute("DELETE FROM leases WHERE expires_at <= ?1", [now])?;
            transaction.execute("DELETE FROM held_pushes WHERE account = ?1", [&account])?;
            transaction.execute(
                "INSERT INTO leases (device_id, tab_id, expires_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(device_id, tab_id) DO UPDATE SET expires_at = excluded.expires_at",
                params![device_id, tab_id, expires_at],
            )?;
            transaction.commit()?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn release_lease(
        &self,
        device_id: String,
        secret: String,
        tab_id: String,
    ) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            let connection = connect(&path)?;
            authenticate_device(&connection, &device_id, &secret)?;
            connection.execute(
                "DELETE FROM leases WHERE device_id = ?1 AND tab_id = ?2",
                params![device_id, tab_id],
            )?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn hold_if_leased(
        &self,
        account: String,
        route_id: String,
        body: Vec<u8>,
        ttl: u32,
        urgency: String,
        now: i64,
    ) -> Result<bool> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<bool> {
            let mut connection = connect(&path)?;
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            transaction.execute("DELETE FROM leases WHERE expires_at <= ?1", [now])?;
            let leased = transaction.query_row(
                "SELECT EXISTS(
                   SELECT 1 FROM leases
                   JOIN devices ON devices.id = leases.device_id
                   WHERE devices.account = ?1 AND leases.expires_at > ?2
                 )",
                params![account, now],
                |row| row.get::<_, bool>(0),
            )?;
            if leased {
                transaction.execute(
                    "INSERT INTO held_pushes (account, route_id, body, ttl, urgency, held_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![account, route_id, body, ttl, urgency, now],
                )?;
                let held_count = transaction.query_row(
                    "SELECT COUNT(*) FROM held_pushes WHERE account = ?1",
                    [&account],
                    |row| row.get::<_, u32>(0),
                )?;
                let overflow = held_count.saturating_sub(MAX_HELD_PUSHES_PER_ACCOUNT);
                if overflow > 0 {
                    transaction.execute(
                        "DELETE FROM held_pushes WHERE id IN (
                           SELECT id FROM held_pushes
                           WHERE account = ?1
                           ORDER BY id
                           LIMIT ?2
                         )",
                        params![account, overflow],
                    )?;
                }
            }
            transaction.commit()?;
            Ok(leased)
        })
        .await?
    }

    /// The oldest deliverable held push on any route but `waiting_routes`.
    pub(crate) async fn next_held(
        &self,
        now: i64,
        waiting_routes: &[String],
    ) -> Result<Option<HeldPush>> {
        let path = Arc::clone(&self.path);
        let waiting_routes = serde_json::Value::from(waiting_routes).to_string();
        self.spawn(move || -> Result<Option<HeldPush>> {
            let connection = connect(&path)?;
            connection.execute("DELETE FROM leases WHERE expires_at <= ?1", [now])?;
            connection.execute(
                "DELETE FROM held_pushes WHERE held_at + ttl * 1000 <= ?1",
                [now],
            )?;
            connection.execute(
                "DELETE FROM held_pushes WHERE route_id IN (
                   SELECT id FROM routes WHERE state != 'active'
                 )",
                [],
            )?;
            connection
                .query_row(
                    &format!(
                        "SELECT held_pushes.id, routes.device_id, held_pushes.route_id,
                            held_pushes.body, held_pushes.ttl, held_pushes.urgency,
                            held_pushes.held_at, {}
                     FROM held_pushes
                     JOIN routes ON routes.id = held_pushes.route_id
                     JOIN devices ON devices.id = routes.device_id
                     WHERE NOT EXISTS (
                       SELECT 1 FROM leases
                       JOIN devices AS leased_devices ON leased_devices.id = leases.device_id
                       WHERE leased_devices.account = held_pushes.account
                         AND leases.expires_at > ?1
                     )
                     AND held_pushes.route_id NOT IN (SELECT value FROM json_each(?2))
                     ORDER BY held_pushes.id
                     LIMIT 1",
                        target_select_list("devices")
                    ),
                    params![now, waiting_routes],
                    |row| {
                        let ttl = row.get::<_, u32>(4)?;
                        let held_at = row.get::<_, i64>(6)?;
                        Ok(HeldPush {
                            id: row.get(0)?,
                            device_id: row.get(1)?,
                            route_id: row.get(2)?,
                            body: row.get(3)?,
                            ttl: remaining_ttl(ttl, held_at, now),
                            urgency: row.get(5)?,
                            target: PushTarget::from_row(row, 7)?,
                        })
                    },
                )
                .optional()
                .map_err(Into::into)
        })
        .await?
    }

    pub(crate) async fn delete_held(&self, id: i64) -> Result<()> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<()> {
            connect(&path)?.execute("DELETE FROM held_pushes WHERE id = ?1", [id])?;
            Ok(())
        })
        .await?
    }

    pub(crate) async fn next_held_deadline(&self, now: i64) -> Result<Option<i64>> {
        let path = Arc::clone(&self.path);
        self.spawn(move || -> Result<Option<i64>> {
            connect(&path)?
                .query_row(
                    "SELECT MIN(
                       CASE
                         WHEN lease_deadline IS NULL OR push_deadline < lease_deadline
                           THEN push_deadline
                         ELSE lease_deadline
                       END
                     )
                     FROM (
                       SELECT held_at + ttl * 1000 AS push_deadline,
                              (
                                SELECT MAX(leases.expires_at)
                                FROM leases
                                JOIN devices ON devices.id = leases.device_id
                                WHERE devices.account = held_pushes.account
                                  AND leases.expires_at > ?1
                              ) AS lease_deadline
                       FROM held_pushes
                     )",
                    [now],
                    |row| row.get(0),
                )
                .map_err(Into::into)
        })
        .await?
    }
}

fn migrate_schema(connection: &Connection, version: u32) -> Result<()> {
    match version {
        0 => create_schema(connection)?,
        1 => migrate_schema_one(connection)?,
        2 => migrate_schema_two(connection)?,
        3 => migrate_schema_three(connection)?,
        4 => migrate_schema_four(connection)?,
        SINGLE_PLATFORM_SCHEMA_VERSION | SCHEMA_VERSION => {}
        version => {
            return Err(Error::Config(format!(
                "database schema version {version} is newer than supported version {SCHEMA_VERSION}"
            )));
        }
    }
    if version < SCHEMA_VERSION {
        migrate_schema_five(connection)?;
    }
    Ok(())
}

fn migrate_schema_five(connection: &Connection) -> Result<()> {
    connection.pragma_update(None, "foreign_keys", "OFF")?;
    let migrated = rebuild_devices_for_push_targets(connection);
    connection.pragma_update(None, "foreign_keys", "ON")?;
    migrated
}

fn rebuild_devices_for_push_targets(connection: &Connection) -> Result<()> {
    let transaction = Transaction::new_unchecked(connection, TransactionBehavior::Immediate)?;
    let version =
        transaction.pragma_query_value(None, "user_version", |row| row.get::<_, u32>(0))?;
    if version >= SCHEMA_VERSION {
        return Ok(());
    }
    transaction.execute_batch(
        "CREATE TABLE devices_v6 (
           id TEXT PRIMARY KEY, account TEXT NOT NULL, secret_hash BLOB NOT NULL,
           platform TEXT NOT NULL CHECK (platform IN ('web_push', 'apns')),
           address TEXT NOT NULL, p256dh TEXT, auth TEXT,
           apns_environment TEXT CHECK (apns_environment IN ('production', 'sandbox')),
           created_at INTEGER NOT NULL DEFAULT (unixepoch()),
           CHECK (
             (platform = 'web_push' AND p256dh IS NOT NULL AND auth IS NOT NULL
               AND apns_environment IS NULL)
             OR (platform = 'apns' AND p256dh IS NULL AND auth IS NULL
               AND apns_environment IS NOT NULL)
           )
         );
         INSERT INTO devices_v6 (id, account, secret_hash, platform, address, p256dh, auth,
                                 created_at)
           SELECT id, account, secret_hash, 'web_push', endpoint, p256dh, auth, created_at
           FROM devices;
         DROP TABLE devices;
         ALTER TABLE devices_v6 RENAME TO devices;
         PRAGMA user_version = 6;",
    )?;
    let dangling_table = transaction
        .query_row("PRAGMA foreign_key_check", [], |row| {
            row.get::<_, String>(0)
        })
        .optional()?;
    if let Some(table) = dangling_table {
        return Err(Error::Config(format!(
            "the push-target migration found {table} rows that reference missing devices"
        )));
    }
    transaction.commit()?;
    Ok(())
}

fn create_schema(connection: &Connection) -> Result<()> {
    connection.execute_batch(
        "BEGIN;
         CREATE TABLE devices (
           id TEXT PRIMARY KEY, account TEXT NOT NULL, secret_hash BLOB NOT NULL,
           endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
           created_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE TABLE routes (
           id TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id),
           state TEXT NOT NULL CHECK (state IN ('probing', 'active', 'dead')),
           home_vapid BLOB NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX routes_device ON routes(device_id);
         CREATE TABLE leases (
           device_id TEXT NOT NULL REFERENCES devices(id), tab_id TEXT NOT NULL,
           expires_at INTEGER NOT NULL, PRIMARY KEY (device_id, tab_id)
         );
         CREATE TABLE held_pushes (
           id INTEGER PRIMARY KEY, account TEXT NOT NULL,
           route_id TEXT NOT NULL REFERENCES routes(id), body BLOB NOT NULL,
           ttl INTEGER NOT NULL,
           urgency TEXT NOT NULL CHECK (urgency IN ('very-low', 'low', 'normal', 'high')),
           held_at INTEGER NOT NULL
         );
         CREATE INDEX held_pushes_account ON held_pushes(account);
         CREATE TABLE retired_devices (
           id TEXT PRIMARY KEY, secret_hash BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE TABLE dead_endpoints (
           route_id TEXT PRIMARY KEY, account TEXT NOT NULL, home_vapid BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX dead_endpoints_account ON dead_endpoints(account);
         PRAGMA user_version = 5;
         COMMIT;",
    )?;
    Ok(())
}

fn migrate_schema_one(connection: &Connection) -> Result<()> {
    connection.execute_batch(
        "BEGIN;
         CREATE TABLE leases (
           device_id TEXT NOT NULL REFERENCES devices(id), tab_id TEXT NOT NULL,
           expires_at INTEGER NOT NULL, PRIMARY KEY (device_id, tab_id)
         );
         CREATE TABLE held_pushes (
           id INTEGER PRIMARY KEY, account TEXT NOT NULL,
           route_id TEXT NOT NULL REFERENCES routes(id), body BLOB NOT NULL,
           ttl INTEGER NOT NULL,
           urgency TEXT NOT NULL CHECK (urgency IN ('very-low', 'low', 'normal', 'high')),
           held_at INTEGER NOT NULL
         );
         CREATE INDEX held_pushes_account ON held_pushes(account);
         CREATE TABLE retired_devices (
           id TEXT PRIMARY KEY, secret_hash BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE TABLE dead_endpoints (
           route_id TEXT PRIMARY KEY, account TEXT NOT NULL, home_vapid BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX dead_endpoints_account ON dead_endpoints(account);
         PRAGMA user_version = 5;
         COMMIT;",
    )?;
    Ok(())
}

fn migrate_schema_two(connection: &Connection) -> Result<()> {
    connection.execute_batch(
        "BEGIN;
         CREATE TABLE retired_devices (
           id TEXT PRIMARY KEY, secret_hash BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE TABLE dead_endpoints (
           route_id TEXT PRIMARY KEY, account TEXT NOT NULL, home_vapid BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX dead_endpoints_account ON dead_endpoints(account);
         INSERT OR IGNORE INTO dead_endpoints (route_id, account, home_vapid)
           SELECT routes.id, devices.account, routes.home_vapid FROM routes
           JOIN devices ON devices.id = routes.device_id WHERE routes.state = 'dead';
         DELETE FROM held_pushes WHERE route_id IN (
           SELECT id FROM routes WHERE state = 'dead'
         );
         DELETE FROM routes WHERE state = 'dead';
         ALTER TABLE held_pushes ADD COLUMN urgency TEXT NOT NULL DEFAULT 'normal'
           CHECK (urgency IN ('very-low', 'low', 'normal', 'high'));
         PRAGMA user_version = 5;
         COMMIT;",
    )?;
    Ok(())
}

fn migrate_schema_three(connection: &Connection) -> Result<()> {
    connection.execute_batch(
        "BEGIN;
         ALTER TABLE held_pushes ADD COLUMN urgency TEXT NOT NULL DEFAULT 'normal'
           CHECK (urgency IN ('very-low', 'low', 'normal', 'high'));
         DROP TABLE dead_endpoints;
         CREATE TABLE dead_endpoints (
           route_id TEXT PRIMARY KEY, account TEXT NOT NULL, home_vapid BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX dead_endpoints_account ON dead_endpoints(account);
         PRAGMA user_version = 5;
         COMMIT;",
    )?;
    Ok(())
}

fn migrate_schema_four(connection: &Connection) -> Result<()> {
    connection.execute_batch(
        "BEGIN;
         DROP TABLE dead_endpoints;
         CREATE TABLE dead_endpoints (
           route_id TEXT PRIMARY KEY, account TEXT NOT NULL, home_vapid BLOB NOT NULL,
           retired_at INTEGER NOT NULL DEFAULT (unixepoch())
         );
         CREATE INDEX dead_endpoints_account ON dead_endpoints(account);
         PRAGMA user_version = 5;
         COMMIT;",
    )?;
    Ok(())
}

fn connect(path: &PathBuf) -> Result<Connection> {
    let connection = Connection::open(path)?;
    connection.pragma_update(None, "foreign_keys", "ON")?;
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    Ok(connection)
}

fn secure_database_file(path: &Path) -> Result<()> {
    let mut options = OpenOptions::new();
    options.create(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt as _, PermissionsExt as _};

        options.mode(0o600);
        drop(options.open(path)?);
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
    }
    #[cfg(not(unix))]
    drop(options.open(path)?);
    Ok(())
}

fn retire_devices_for_address(
    transaction: &rusqlite::Transaction<'_>,
    target: &PushTarget,
    except: Option<&str>,
) -> Result<()> {
    let devices = {
        let mut statement = transaction.prepare(
            "SELECT id FROM devices
             WHERE platform = ?1 AND address = ?2 AND (?3 IS NULL OR id != ?3) ORDER BY id",
        )?;
        statement
            .query_map(
                params![target.platform(), target.address(), except],
                |row| row.get(0),
            )?
            .collect::<rusqlite::Result<Vec<String>>>()?
    };
    for device in devices {
        retire_device(transaction, &device)?;
    }
    Ok(())
}

fn retire_device(transaction: &rusqlite::Transaction<'_>, device_id: &str) -> Result<()> {
    let secret_hash = transaction
        .query_row(
            "SELECT secret_hash FROM devices WHERE id = ?1",
            [device_id],
            |row| row.get::<_, Vec<u8>>(0),
        )
        .optional()?
        .ok_or_else(|| retired_or_missing(transaction, device_id))?;
    let routes = {
        let mut statement = transaction.prepare("SELECT id FROM routes WHERE device_id = ?1")?;
        statement
            .query_map([device_id], |row| row.get(0))?
            .collect::<rusqlite::Result<Vec<String>>>()?
    };
    for route in routes {
        retire_route(transaction, &route)?;
    }
    transaction.execute("DELETE FROM leases WHERE device_id = ?1", [device_id])?;
    transaction.execute("DELETE FROM devices WHERE id = ?1", [device_id])?;
    transaction.execute(
        "INSERT OR REPLACE INTO retired_devices (id, secret_hash) VALUES (?1, ?2)",
        params![device_id, secret_hash],
    )?;
    Ok(())
}

fn retire_home_routes(
    transaction: &rusqlite::Transaction<'_>,
    device_id: &str,
    home_vapid: &[u8],
) -> Result<()> {
    let routes = {
        let mut statement = transaction.prepare(
            "SELECT id FROM routes WHERE device_id = ?1 AND home_vapid = ?2 ORDER BY id",
        )?;
        statement
            .query_map(params![device_id, home_vapid], |row| row.get(0))?
            .collect::<rusqlite::Result<Vec<String>>>()?
    };
    for route in routes {
        retire_route(transaction, &route)?;
    }
    Ok(())
}

fn retire_home_routes_except(
    transaction: &rusqlite::Transaction<'_>,
    device_id: &str,
    home_vapid: &[u8],
    retained_route: &str,
) -> Result<()> {
    let routes = {
        let mut statement = transaction.prepare(
            "SELECT id FROM routes
             WHERE device_id = ?1 AND home_vapid = ?2 AND id != ?3 ORDER BY id",
        )?;
        statement
            .query_map(params![device_id, home_vapid, retained_route], |row| {
                row.get(0)
            })?
            .collect::<rusqlite::Result<Vec<String>>>()?
    };
    for route in routes {
        retire_route(transaction, &route)?;
    }
    Ok(())
}

fn retire_route(transaction: &rusqlite::Transaction<'_>, route_id: &str) -> Result<()> {
    let retired = transaction
        .query_row(
            "SELECT devices.account, routes.home_vapid FROM routes
             JOIN devices ON devices.id = routes.device_id WHERE routes.id = ?1",
            [route_id],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?)),
        )
        .optional()?;
    let Some((account, home_vapid)) = retired else {
        return Ok(());
    };
    transaction.execute("DELETE FROM held_pushes WHERE route_id = ?1", [route_id])?;
    transaction.execute("DELETE FROM routes WHERE id = ?1", [route_id])?;
    transaction.execute(
        "INSERT OR IGNORE INTO dead_endpoints (route_id, account, home_vapid)
         VALUES (?1, ?2, ?3)",
        params![route_id, account, home_vapid],
    )?;
    Ok(())
}

fn load_route(connection: &Connection, route_id: &str) -> Result<Option<StoredRoute>> {
    connection
        .query_row(
            &format!(
                "SELECT routes.state, routes.device_id, devices.account, routes.home_vapid,
                        routes.created_at, {}
                 FROM routes JOIN devices ON devices.id = routes.device_id
                 WHERE routes.id = ?1",
                target_select_list("devices")
            ),
            [route_id],
            |row| {
                Ok(StoredRoute {
                    state: row.get(0)?,
                    device_id: row.get(1)?,
                    account: row.get(2)?,
                    home_vapid: row.get(3)?,
                    created_at: row.get(4)?,
                    target: PushTarget::from_row(row, 5)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
}

fn classify_route(stored: Option<StoredRoute>) -> Result<Route> {
    match stored {
        Some(route) if route.state == "probing" => Ok(Route::Probing),
        Some(route) if route.state == "active" => Ok(Route::Active {
            device_id: route.device_id,
            account: route.account,
            home_vapid: route.home_vapid,
            target: route.target,
        }),
        _ => Err(Error::NotFound),
    }
}

fn probing_route_expired(route: &StoredRoute, now: i64) -> bool {
    route.state == "probing" && route.created_at <= now.saturating_sub(PROBING_ROUTE_TTL_SECONDS)
}

fn expire_probing_route(
    transaction: &rusqlite::Transaction<'_>,
    route_id: &str,
    now: i64,
) -> Result<bool> {
    let expired = transaction.query_row(
        "SELECT EXISTS(
           SELECT 1 FROM routes
           WHERE id = ?1 AND state = 'probing' AND created_at <= ?2
         )",
        params![route_id, now.saturating_sub(PROBING_ROUTE_TTL_SECONDS)],
        |row| row.get(0),
    )?;
    if expired {
        retire_route(transaction, route_id)?;
    }
    Ok(expired)
}

fn expire_probing_routes(transaction: &rusqlite::Transaction<'_>, now: i64) -> Result<Vec<String>> {
    let routes = {
        let mut statement = transaction.prepare(
            "SELECT id FROM routes WHERE state = 'probing' AND created_at <= ?1 ORDER BY id",
        )?;
        statement
            .query_map([now.saturating_sub(PROBING_ROUTE_TTL_SECONDS)], |row| {
                row.get(0)
            })?
            .collect::<rusqlite::Result<Vec<String>>>()?
    };
    for route in &routes {
        retire_route(transaction, route)?;
    }
    Ok(routes)
}

fn gc_device_if_empty(transaction: &rusqlite::Transaction<'_>, device_id: &str) -> Result<()> {
    let has_routes = transaction.query_row(
        "SELECT EXISTS(SELECT 1 FROM routes WHERE device_id = ?1)",
        [device_id],
        |row| row.get::<_, bool>(0),
    )?;
    if !has_routes {
        retire_device(transaction, device_id)?;
    }
    Ok(())
}

fn authenticate_device(connection: &Connection, id: &str, secret: &str) -> Result<()> {
    let expected = connection
        .query_row(
            "SELECT secret_hash FROM devices WHERE id = ?1",
            [id],
            |row| row.get::<_, Vec<u8>>(0),
        )
        .optional()?;
    let given = secret_hash(secret);
    if expected
        .as_deref()
        .is_some_and(|hash| hash.ct_eq(given.as_slice()).into())
    {
        Ok(())
    } else if connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM retired_devices WHERE id = ?1)",
        [id],
        |row| row.get::<_, bool>(0),
    )? {
        Err(Error::Gone)
    } else {
        Err(Error::Unauthorized)
    }
}

fn retired_or_missing(connection: &Connection, id: &str) -> Error {
    match connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM retired_devices WHERE id = ?1)",
        [id],
        |row| row.get::<_, bool>(0),
    ) {
        Ok(true) => Error::Gone,
        _ => Error::NotFound,
    }
}

fn route_device(connection: &Connection, route_id: &str) -> Result<String> {
    connection
        .query_row(
            "SELECT device_id FROM routes WHERE id = ?1 AND state != 'dead'",
            [route_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or(Error::NotFound)
}

fn device_account(connection: &Connection, device_id: &str) -> Result<String> {
    connection
        .query_row(
            "SELECT account FROM devices WHERE id = ?1",
            [device_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or(Error::NotFound)
}

fn random_token() -> Result<String> {
    let mut bytes = [0_u8; 16];
    getrandom::fill(&mut bytes)
        .map_err(|error| Error::Config(format!("secure randomness is unavailable: {error}")))?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

fn secret_hash(secret: &str) -> Vec<u8> {
    Sha256::digest(secret.as_bytes()).to_vec()
}

fn remaining_ttl(ttl: u32, held_at: i64, now: i64) -> u32 {
    let elapsed_milliseconds = now.saturating_sub(held_at);
    let elapsed_seconds = elapsed_milliseconds.saturating_add(999) / 1_000;
    let elapsed_seconds = u32::try_from(elapsed_seconds).unwrap_or(u32::MAX);
    ttl.saturating_sub(elapsed_seconds)
}

fn unix_seconds() -> i64 {
    time::OffsetDateTime::now_utc().unix_timestamp()
}

#[cfg(test)]
mod tests {
    use std::{fmt::Write as _, sync::Arc, task::Poll};

    use futures::{pin_mut, poll};

    use super::{
        Database, MAX_CONCURRENT_DATABASE_TASKS, MAX_DEVICES_PER_ACCOUNT,
        MAX_HELD_PUSHES_PER_ACCOUNT, MAX_ROUTES_PER_DEVICE,
    };
    use crate::{
        Error,
        target::{ApnsEnvironment, ApnsTarget, PushTarget, WebPushTarget},
    };

    fn target(index: u32) -> PushTarget {
        PushTarget::WebPush(WebPushTarget {
            endpoint: format!("https://push.example/{index}"),
            p256dh: "key".to_owned(),
            auth: "auth".to_owned(),
        })
    }

    #[tokio::test]
    async fn bounds_concurrent_blocking_database_tasks() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let database = Database::open(temporary.path().join("relay.sqlite3"))
            .await
            .expect("database");
        let permits = (0..MAX_CONCURRENT_DATABASE_TASKS)
            .map(|_| {
                Arc::clone(&database.tasks)
                    .try_acquire_owned()
                    .expect("configured database task permit")
            })
            .collect::<Vec<_>>();
        assert!(
            Arc::clone(&database.tasks).try_acquire_owned().is_err(),
            "database task limiter admitted an extra operation"
        );

        let operation = database.spawn(|| Ok(()));
        pin_mut!(operation);
        assert!(matches!(poll!(operation.as_mut()), Poll::Pending));

        drop(permits);
        operation
            .await
            .expect("database task")
            .expect("database operation");
    }

    #[tokio::test]
    async fn caps_devices_per_account_and_live_routes_per_device() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let database = Database::open(temporary.path().join("relay.sqlite3"))
            .await
            .expect("database");
        let first = database
            .create_device("mel".to_owned(), target(0))
            .await
            .expect("first device");
        for index in 1..MAX_DEVICES_PER_ACCOUNT {
            database
                .create_device("mel".to_owned(), target(index))
                .await
                .expect("device within limit");
        }
        let extra_device = database
            .create_device("mel".to_owned(), target(MAX_DEVICES_PER_ACCOUNT))
            .await;
        assert!(matches!(extra_device, Err(Error::Capacity)));

        for index in 0..MAX_ROUTES_PER_DEVICE {
            database
                .ensure_route(
                    first.id.clone(),
                    first.secret.clone(),
                    vec![u8::try_from(index).expect("route index"); 65],
                    None,
                )
                .await
                .expect("route within limit");
        }
        let extra_route = database
            .ensure_route(first.id, first.secret, vec![255; 65], None)
            .await;
        assert!(matches!(extra_route, Err(Error::Capacity)));
    }

    async fn leased_route(database: &Database, index: u32, now: i64) -> String {
        let device = database
            .create_device("mel".to_owned(), target(index))
            .await
            .expect("device");
        let route = database
            .ensure_route(device.id.clone(), device.secret.clone(), vec![4, 1], None)
            .await
            .expect("route");
        database
            .renew_lease(
                device.id,
                device.secret,
                "tab".to_owned(),
                now,
                now + 75_000,
            )
            .await
            .expect("lease");
        route.id
    }

    fn held_bodies(path: &std::path::Path) -> Vec<String> {
        let connection = rusqlite::Connection::open(path).expect("connection");
        let mut statement = connection
            .prepare("SELECT CAST(body AS TEXT) FROM held_pushes ORDER BY id")
            .expect("held push query");
        statement
            .query_map([], |row| row.get(0))
            .expect("held push rows")
            .collect::<rusqlite::Result<_>>()
            .expect("held push bodies")
    }

    #[tokio::test]
    async fn held_pushes_over_the_account_cap_drop_the_oldest_from_any_device() {
        const NOW: i64 = 1_762_000_000_000;
        let temporary = tempfile::tempdir().expect("temporary state");
        let path = temporary.path().join("relay.sqlite3");
        let database = Database::open(path.clone()).await.expect("database");
        let phone_route = leased_route(&database, 0, NOW).await;
        let laptop_route = leased_route(&database, 1, NOW).await;
        rusqlite::Connection::open(&path)
            .expect("connection")
            .execute(
                "WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ?2)
                 INSERT INTO held_pushes (account, route_id, body, ttl, urgency, held_at)
                 SELECT 'mel', ?1, CAST('held-' || i AS BLOB), 600, 'high', ?3 FROM n",
                rusqlite::params![phone_route, MAX_HELD_PUSHES_PER_ACCOUNT - 1, NOW],
            )
            .expect("held pushes up to one below the cap");
        let hold_push = |route: &str, body: String| {
            database.hold_if_leased(
                "mel".to_owned(),
                route.to_owned(),
                body.into_bytes(),
                600,
                "high".to_owned(),
                NOW,
            )
        };
        let cap = usize::try_from(MAX_HELD_PUSHES_PER_ACCOUNT).expect("cap fits usize");

        let last_fitting = format!("held-{}", cap - 1);
        assert!(
            hold_push(&laptop_route, last_fitting.clone())
                .await
                .expect("hold")
        );
        let held = held_bodies(&path);
        assert_eq!(held.len(), cap);
        assert_eq!(
            (held[0].as_str(), held[cap - 1].as_str()),
            ("held-0", last_fitting.as_str())
        );

        let overflow = format!("held-{cap}");
        assert!(
            hold_push(&laptop_route, overflow.clone())
                .await
                .expect("hold")
        );
        let held = held_bodies(&path);
        assert_eq!(held.len(), cap);
        assert_eq!(
            (held[0].as_str(), held[cap - 1].as_str()),
            ("held-1", overflow.as_str())
        );
    }

    #[tokio::test]
    async fn dead_endpoints_are_scoped_bounded_and_acknowledged() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let path = temporary.path().join("relay.sqlite3");
        let database = Database::open(path.clone()).await.expect("database");
        let device = database
            .create_device("mel".to_owned(), target(0))
            .await
            .expect("device");
        let first_home = vec![1_u8; 65];
        let second_home = vec![2_u8; 65];
        let connection = rusqlite::Connection::open(path).expect("connection");
        for index in 0..6 {
            connection
                .execute(
                    "INSERT INTO dead_endpoints (route_id, account, home_vapid)
                     VALUES (?1, 'mel', ?2)",
                    rusqlite::params![format!("first-{index}"), first_home],
                )
                .expect("first-home endpoint");
        }
        connection
            .execute(
                "INSERT INTO dead_endpoints (route_id, account, home_vapid)
                 VALUES ('second-0', 'mel', ?1)",
                [&second_home],
            )
            .expect("second-home endpoint");

        let batch = database
            .dead_endpoints(device.id.clone(), device.secret.clone(), first_home.clone())
            .await
            .expect("first batch");
        assert_eq!(
            batch,
            (0..5)
                .map(|index| format!("first-{index}"))
                .collect::<Vec<_>>()
        );
        assert_eq!(
            database
                .dead_endpoints(device.id.clone(), device.secret.clone(), second_home,)
                .await
                .expect("other home"),
            vec!["second-0"]
        );
        database
            .acknowledge_dead_endpoints(
                device.id.clone(),
                device.secret.clone(),
                first_home.clone(),
                batch,
            )
            .await
            .expect("acknowledge batch");
        assert_eq!(
            database
                .dead_endpoints(device.id, device.secret, first_home)
                .await
                .expect("remaining batch"),
            vec!["first-5"]
        );
    }

    const FCM_ENDPOINT: &str = "https://fcm.googleapis.com/fcm/send/dX2-pqLk3uA:APA91bH";
    const P256DH: &str =
        "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
    const AUTH: &str = "tBHItJI5svbpez7KI4CCXg";
    const APNS_TOKEN: &str = "5f1c6e0b9a3d4c2e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e";

    fn single_platform_database(path: &std::path::Path) -> rusqlite::Connection {
        let connection = rusqlite::Connection::open(path).expect("connection");
        super::create_schema(&connection).expect("schema version 5");
        connection
            .execute_batch(&format!(
                "INSERT INTO devices (id, account, secret_hash, endpoint, p256dh, auth, created_at)
                   VALUES ('phone', 'mel', X'{phone_hash}', '{FCM_ENDPOINT}', '{P256DH}',
                           '{AUTH}', 1762000000),
                          ('laptop', 'mel', X'00', 'https://web.push.apple.com/QGx3', '{P256DH}',
                           '{AUTH}', 1762000100);
                 INSERT INTO routes (id, device_id, state, home_vapid)
                   VALUES ('phone-route', 'phone', 'active', X'04AA'),
                          ('laptop-route', 'laptop', 'probing', X'04AA');
                 INSERT INTO leases (device_id, tab_id, expires_at) VALUES ('laptop', 'tab', 1);
                 INSERT INTO held_pushes (account, route_id, body, ttl, urgency, held_at)
                   VALUES ('mel', 'phone-route', X'C1C2', 600, 'high', 1762000000000);
                 INSERT INTO retired_devices (id, secret_hash) VALUES ('old-phone', X'01');
                 INSERT INTO dead_endpoints (route_id, account, home_vapid)
                   VALUES ('old-route', 'mel', X'04AA');",
                phone_hash = hex(&super::secret_hash("phone-secret")),
            ))
            .expect("schema version 5 rows");
        connection
    }

    fn hex(bytes: &[u8]) -> String {
        bytes.iter().fold(String::new(), |mut text, byte| {
            write!(text, "{byte:02X}").expect("writing to a String");
            text
        })
    }

    fn fcm_target() -> PushTarget {
        PushTarget::WebPush(WebPushTarget {
            endpoint: FCM_ENDPOINT.to_owned(),
            p256dh: P256DH.to_owned(),
            auth: AUTH.to_owned(),
        })
    }

    #[tokio::test]
    async fn migration_keeps_single_platform_devices_as_web_push_targets() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let path = temporary.path().join("relay.sqlite3");
        drop(single_platform_database(&path));

        let database = Database::open(path.clone())
            .await
            .expect("migrated database");

        let super::Route::Active { target, .. } = database
            .route("phone-route".to_owned())
            .await
            .expect("active route")
        else {
            panic!("the active route must stay active");
        };
        assert_eq!(target, fcm_target());
        let held = database
            .next_held(1_762_000_001_000, &[])
            .await
            .expect("held query")
            .expect("held push survives");
        assert_eq!(
            (held.route_id.as_str(), held.target),
            ("phone-route", fcm_target())
        );
        database
            .ensure_route(
                "phone".to_owned(),
                "phone-secret".to_owned(),
                vec![4, 0xBB],
                None,
            )
            .await
            .expect("device secret still authenticates");
        let connection = rusqlite::Connection::open(&path).expect("connection");
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .expect("foreign keys");
        let version = connection
            .pragma_query_value(None, "user_version", |row| row.get::<_, u32>(0))
            .expect("schema version");
        assert_eq!(version, 6);
        let (platforms, created) = connection
            .query_row(
                "SELECT group_concat(platform), group_concat(created_at) FROM devices",
                [],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
            )
            .expect("device rows");
        assert_eq!(platforms, "web_push,web_push");
        assert_eq!(created, "1762000000,1762000100");
        assert!(
            connection
                .execute(
                    "INSERT INTO routes (id, device_id, state, home_vapid)
                     VALUES ('orphan', 'missing', 'active', X'04')",
                    [],
                )
                .is_err(),
            "routes must still reference devices"
        );
    }

    #[tokio::test]
    async fn stored_target_shape_must_match_its_platform() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let path = temporary.path().join("relay.sqlite3");
        Database::open(path.clone()).await.expect("database");
        let connection = rusqlite::Connection::open(path).expect("connection");
        for (platform, p256dh, environment) in [
            ("web_push", None, None),
            ("web_push", Some(P256DH), Some("sandbox")),
            ("apns", Some(P256DH), Some("sandbox")),
            ("apns", None, None),
            ("apns", None, Some("staging")),
        ] {
            let inserted = connection.execute(
                "INSERT INTO devices (id, account, secret_hash, platform, address, p256dh, auth,
                                      apns_environment)
                 VALUES ('bad', 'mel', X'00', ?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![
                    platform,
                    APNS_TOKEN,
                    p256dh,
                    p256dh.map(|_| AUTH),
                    environment
                ],
            );
            assert!(
                inserted.is_err(),
                "{platform} with {p256dh:?}/{environment:?}"
            );
        }
    }

    #[tokio::test]
    async fn apns_targets_round_trip_and_take_over_their_token() {
        let temporary = tempfile::tempdir().expect("temporary state");
        let database = Database::open(temporary.path().join("relay.sqlite3"))
            .await
            .expect("database");
        let apns = PushTarget::Apns(ApnsTarget {
            token: APNS_TOKEN.to_owned(),
            environment: ApnsEnvironment::Sandbox,
        });
        let first = database
            .create_device("mel".to_owned(), apns.clone())
            .await
            .expect("first APNs device");
        let second = database
            .create_device("mel".to_owned(), apns.clone())
            .await
            .expect("reinstalled APNs device");
        let route = database
            .ensure_route(second.id.clone(), second.secret.clone(), vec![4, 1], None)
            .await
            .expect("route");
        database
            .activate_route(route.id.clone(), second.secret)
            .await
            .expect("activation");

        let super::Route::Active { target, .. } =
            database.route(route.id).await.expect("active route")
        else {
            panic!("the route must be active");
        };
        assert_eq!(target, apns);
        let retired = database
            .ensure_route(first.id, first.secret, vec![4, 1], None)
            .await;
        assert!(matches!(retired, Err(Error::Gone)));
    }

    #[test]
    fn device_credentials_debug_redacts_the_secret() {
        let credentials = super::DeviceCredentials {
            id: "device-id".to_owned(),
            secret: "should-never-appear".to_owned(),
        };
        let debug = format!("{credentials:?}");
        assert!(debug.contains("device-id"));
        assert!(!debug.contains("should-never-appear"));
        assert!(debug.contains("[redacted]"));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn database_uses_wal_versioning_and_private_permissions() {
        use std::os::unix::fs::PermissionsExt as _;

        let temporary = tempfile::tempdir().expect("temporary state");
        let path = temporary.path().join("relay.sqlite3");
        Database::open(path.clone()).await.expect("database");
        let connection = rusqlite::Connection::open(&path).expect("connection");
        let version = connection
            .pragma_query_value(None, "user_version", |row| row.get::<_, u32>(0))
            .expect("schema version");
        let journal = connection
            .pragma_query_value(None, "journal_mode", |row| row.get::<_, String>(0))
            .expect("journal mode");
        let mode = std::fs::metadata(path)
            .expect("metadata")
            .permissions()
            .mode()
            & 0o777;
        assert_eq!(version, 6);
        assert_eq!(journal, "wal");
        assert_eq!(mode, 0o600);
    }
}

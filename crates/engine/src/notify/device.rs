use serde_json::Value;
use weblounge_notify_rules::KeyWrite;

use crate::settings;
use crate::storage::{KvBackend, StorageError};

/// The network record's field holding the same value the server key would.
const FIELD: &str = "notify";

/// Design 29's network record. Networks have no `NetworkKey` yet, so the record is keyed by the
/// network label, as the push routes are.
fn record_key(network: &str) -> Vec<u8> {
    format!("settings/network/{network}").into_bytes()
}

/// The rules value this device keeps for `network`, `""` when it keeps none or an invalid one.
pub(crate) async fn load<B: KvBackend>(backend: &B, network: &str) -> Result<String, StorageError> {
    let field = settings::read_field(backend, &record_key(network), FIELD).await?;
    Ok(match field {
        Some(Value::String(value)) => value,
        _ => String::new(),
    })
}

pub(crate) async fn store<B: KvBackend>(
    backend: &B,
    network: &str,
    write: &KeyWrite,
) -> Result<(), StorageError> {
    let value = match write {
        KeyWrite::Set(value) => Some(Value::String(value.clone())),
        KeyWrite::Delete => None,
    };
    settings::write_field(backend, &record_key(network), FIELD, value).await
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use weblounge_notify_rules::KeyWrite;

    use super::{load, record_key, store};
    use crate::settings;
    use crate::storage::{KvBackend, MemoryKv, Space};

    #[tokio::test]
    async fn a_device_without_rules_loads_none() {
        assert_eq!(
            load(&MemoryKv::default(), "Libera").await.expect("load"),
            ""
        );
    }

    #[tokio::test]
    async fn rules_persist_per_network_in_device_settings() {
        let storage = MemoryKv::default();

        store(&storage, "Libera", &KeyWrite::Set("1 l=n q=#random".into()))
            .await
            .expect("store");

        assert_eq!(
            load(&storage, "Libera").await.expect("load"),
            "1 l=n q=#random"
        );
        assert_eq!(load(&storage, "OFTC").await.expect("load"), "");
        assert!(
            storage
                .get(Space::Durable, &record_key("Libera"))
                .await
                .expect("read durable")
                .is_none()
        );
    }

    #[tokio::test]
    async fn deleting_the_rules_keeps_the_record_s_other_fields() {
        let storage = MemoryKv::default();
        let key = record_key("Libera");
        settings::write_field(&storage, &key, "connect_automatically", Some(json!(false)))
            .await
            .expect("seed");
        store(&storage, "Libera", &KeyWrite::Set("1 l=n".into()))
            .await
            .expect("store");

        store(&storage, "Libera", &KeyWrite::Delete)
            .await
            .expect("delete");

        assert_eq!(load(&storage, "Libera").await.expect("load"), "");
        assert_eq!(
            settings::read_field(&storage, &key, "connect_automatically")
                .await
                .expect("read"),
            Some(json!(false))
        );
    }

    #[tokio::test]
    async fn a_value_that_is_not_text_loads_as_none() {
        let storage = MemoryKv::default();
        settings::write_field(&storage, &record_key("Libera"), "notify", Some(json!(3)))
            .await
            .expect("seed");

        assert_eq!(load(&storage, "Libera").await.expect("load"), "");
    }
}

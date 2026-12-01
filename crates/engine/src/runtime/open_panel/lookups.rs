//! The server lookups behind the open panel, each within design 42's budget.

use std::{
    future::Future,
    sync::{Arc, Mutex},
};

use tokio::sync::mpsc;

use crate::{
    EngineToUi, NetworkId, PeerPresence,
    open_lookups::{ListOutcome, OpenLookups},
    open_panel::{ListedChannel, Person},
    paused_lookups::{PausedLookups, TYPING_PAUSE},
    runtime::{RunningNetwork, RuntimeState, delay, lock, spawn_task},
};

/// Sends `LIST` when the cached list is missing or stale.
pub(super) fn start_list(running: &mut RunningNetwork, landing: &Landing) {
    if !running.model.is_online() || !running.open_lookups.list.claim(papo::time::now()) {
        return;
    }
    let (client, landing) = (running.client.clone(), landing.clone());
    spawn_task(async move {
        let outcome = match client.list().await {
            Ok(entries) => {
                ListOutcome::Listed(entries.into_iter().map(ListedChannel::from_entry).collect())
            }
            Err(papo::Error::StateLimit(_)) => ListOutcome::TooLarge,
            Err(_) => ListOutcome::Failed,
        };
        landing.land(|lookups| lookups.list.finish(outcome, papo::time::now()));
    });
}

/// Asks `ask` about `key` once typing pauses, then about whatever the user paused on while it
/// was in flight; `None` cancels a waiting key.
pub(super) fn start_paused_lookup<V, Answer>(
    running: &mut RunningNetwork,
    landing: &Landing,
    key: Option<String>,
    lookups: fn(&mut OpenLookups) -> &mut PausedLookups<V>,
    ask: fn(papo::Client, String) -> Answer,
) where
    V: Send + 'static,
    Answer: Future<Output = V> + Send + 'static,
{
    let online = running.model.is_online();
    let Some(ticket) = lookups(&mut running.open_lookups).want(key.filter(|_| online)) else {
        return;
    };
    let (client, landing) = (running.client.clone(), landing.clone());
    spawn_task(async move {
        delay(TYPING_PAUSE).await;
        let Some(mut next) = landing.update(|all| lookups(all).paused(ticket)) else {
            landing.land(|_| ());
            return;
        };
        while let Some(key) = next {
            let value = ask(client.clone(), key.clone()).await;
            next = landing
                .land(|all| lookups(all).answered(key, value))
                .flatten();
        }
    });
}

/// The person `WHO nick` reports; a failure counts as nobody, so it isn't asked again.
pub(super) async fn who(client: papo::Client, nick: String) -> Option<Person> {
    let entries = client.who(nick.as_str()).await.ok()?;
    let casemapping = crate::name_key::casemapping(&client.snapshot());
    entries
        .into_iter()
        .find(|entry| casemapping.fold(entry.user.nick().as_str()) == nick)
        .map(|entry| Person {
            nick: entry.user.nick().to_string(),
            presence: match entry.away {
                papo::AwayStatus::Away { .. } => Some(PeerPresence::Away),
                papo::AwayStatus::Present => Some(PeerPresence::Online),
                _ => None,
            },
            bot: entry.is_bot == Some(true),
        })
}

/// The channels `LIST mask` reports; a failure counts as none, so it isn't asked again.
pub(super) async fn list_matching(client: papo::Client, mask: String) -> Vec<ListedChannel> {
    client
        .list()
        .channels([mask])
        .await
        .map(|entries| entries.into_iter().map(ListedChannel::from_entry).collect())
        .unwrap_or_default()
}

/// Where a lookup's answer goes once the server replies: the same connection, if it is still
/// the running one.
#[derive(Clone)]
pub(super) struct Landing {
    state: Arc<Mutex<RuntimeState>>,
    outbound: mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    network_id: NetworkId,
}

impl Landing {
    pub(super) fn new(
        running: &RunningNetwork,
        state: &Arc<Mutex<RuntimeState>>,
        outbound: &mpsc::UnboundedSender<EngineToUi>,
    ) -> Self {
        Self {
            state: Arc::clone(state),
            outbound: outbound.clone(),
            instance: running.instance,
            network_id: running.model.id(),
        }
    }

    fn update<R>(&self, apply: impl FnOnce(&mut OpenLookups) -> R) -> Option<R> {
        let mut guard = lock(&self.state);
        let running = guard
            .network
            .as_mut()
            .filter(|running| running.instance == self.instance)?;
        Some(apply(&mut running.open_lookups))
    }

    /// Applies an answer and tells every tab to search again. A replaced connection drops the
    /// answer but still tells them, so a panel waiting on it asks the new connection.
    fn land<R>(&self, apply: impl FnOnce(&mut OpenLookups) -> R) -> Option<R> {
        let applied = self.update(apply);
        let _ = self.outbound.send(EngineToUi::OpenSourcesChanged {
            network_id: self.network_id,
        });
        applied
    }
}

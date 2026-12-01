use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use super::{
    RunningNetwork, RuntimeState, delay, lock, rejected_command, spawn_task, valid_channel_input,
    valid_nick_input,
};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId, OpenScope, PeerPresence,
    open_lookups::{ListOutcome, OpenLookups, searches_by_mask},
    open_panel::{JoinedChannel, ListedChannel, Person, Query, Sources, rows},
    paused_lookups::TYPING_PAUSE,
    state::{NetworkModel, is_own_nick},
};

/// Answers one open-panel search from what the engine knows, and starts the lookups the query
/// needs within design 42's budget.
pub(super) fn search(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    command_id: String,
    network_id: NetworkId,
    query: String,
    scope: OpenScope,
) -> Vec<EngineToUi> {
    let mut guard = lock(state);
    let Some(running) = guard
        .network
        .as_mut()
        .filter(|running| running.model.id() == network_id)
    else {
        return rejected_command(command_id, EngineMessageKey::NetworkNotFound);
    };
    let snapshot = running.client.snapshot();
    let parsed = Query::new(
        &query,
        snapshot.isupport().chantypes(),
        crate::name_key::casemapping(&snapshot),
    );
    let people = known_people(&running.model, &snapshot);
    let nick = parsed.nick_to_check(&people, valid_nick_input(&snapshot, parsed.text()));
    let landing = Landing::new(running, state, outbound);
    if scope == OpenScope::Panel {
        start_list(running, &snapshot, &landing);
    }
    start_nick_check(running, nick.clone(), &landing);
    let joined = joined_channels(&running.model);
    let lookups = &running.open_lookups;
    let sources = Sources {
        people: &people,
        joined: &joined,
        listed: lookups.list.channels(),
        confirmed: lookups.nicks.answer(parsed.term()).cloned().flatten(),
        valid_channel: parsed.wants_channel() && valid_channel_input(&snapshot, parsed.text()),
        channels_pending: lookups.list.loading(),
    };
    let pending = sources.channels_pending
        || nick
            .as_deref()
            .is_some_and(|nick| lookups.nicks.pending(nick));
    let rows = rows(&parsed, scope, &sources);
    vec![
        EngineToUi::OpenResults {
            command_id: command_id.clone(),
            network_id,
            query,
            rows,
            pending,
        },
        EngineToUi::CommandResult { id: command_id },
    ]
}

/// Sends `LIST` when the cached list is missing or stale; never on a network that searches by
/// mask instead.
fn start_list(running: &mut RunningNetwork, snapshot: &papo::State, landing: &Landing) {
    if !running.model.is_online()
        || searches_by_mask(snapshot.isupport().elist())
        || !running.open_lookups.list.claim(papo::time::now())
    {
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

/// Asks the server about the typed nick once typing pauses; a newer search replaces or cancels
/// the wait.
fn start_nick_check(running: &mut RunningNetwork, nick: Option<String>, landing: &Landing) {
    let online = running.model.is_online();
    let Some(ticket) = running.open_lookups.nicks.want(nick.filter(|_| online)) else {
        return;
    };
    let (client, landing) = (running.client.clone(), landing.clone());
    spawn_task(async move {
        delay(TYPING_PAUSE).await;
        let mut next = landing
            .update(|lookups| lookups.nicks.paused(ticket))
            .flatten();
        while let Some(nick) = next {
            let found = who(&client, &nick).await;
            next = landing
                .land(|lookups| lookups.nicks.answered(nick, found))
                .flatten();
        }
    });
}

/// The person `WHO nick` reports; a failure counts as nobody, so it isn't asked again.
async fn who(client: &papo::Client, nick: &str) -> Option<Person> {
    let entries = client.who(nick).await.ok()?;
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

/// Where a lookup's answer goes once the server replies: the same connection, if it is still
/// the running one.
#[derive(Clone)]
struct Landing {
    state: Arc<Mutex<RuntimeState>>,
    outbound: mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    network_id: NetworkId,
}

impl Landing {
    fn new(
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

    /// Applies an answer and tells every tab to search again.
    fn land<R>(&self, apply: impl FnOnce(&mut OpenLookups) -> R) -> Option<R> {
        let applied = self.update(apply)?;
        let _ = self.outbound.send(EngineToUi::OpenSourcesChanged {
            network_id: self.network_id,
        });
        Some(applied)
    }
}

/// Past DM peers, then members of joined channels, then watched peers; never this account.
fn known_people(model: &NetworkModel, state: &papo::State) -> Vec<Person> {
    let mut members = state
        .channels()
        .flat_map(|channel| channel.members().map(papo::Member::nick))
        .cloned()
        .collect::<Vec<_>>();
    members.sort();
    members.dedup();
    let mut watched = state.monitored().cloned().collect::<Vec<_>>();
    watched.sort();
    model
        .direct_peers()
        .into_iter()
        .chain(members)
        .chain(watched)
        .filter(|nick| !is_own_nick(state, nick.as_str()))
        .map(|nick| Person {
            presence: model.person_presence(state, &nick),
            bot: crate::direct_peer::bot(state, &nick, false),
            nick: nick.to_string(),
        })
        .collect()
}

fn joined_channels(model: &NetworkModel) -> Vec<JoinedChannel> {
    model
        .joined_channels()
        .map(|channel| JoinedChannel {
            buffer_id: channel.id,
            name: channel.title.clone(),
            topic: channel.topic.clone(),
            users: channel.member_count.unwrap_or_default(),
        })
        .collect()
}

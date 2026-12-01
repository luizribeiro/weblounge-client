use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use super::{
    RunningNetwork, RuntimeState, lock, rejected_command, spawn_task, valid_channel_input,
};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId, OpenScope,
    open_lookups::{ListOutcome, OpenLookups, searches_by_mask},
    open_panel::{JoinedChannel, ListedChannel, Person, Query, Sources, rows},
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
    if scope == OpenScope::Panel {
        start_list(running, &snapshot, state, outbound);
    }
    let parsed = Query::new(
        &query,
        snapshot.isupport().chantypes(),
        crate::name_key::casemapping(&snapshot),
    );
    let people = known_people(&running.model, &snapshot);
    let joined = joined_channels(&running.model);
    let lookups = &running.open_lookups;
    let sources = Sources {
        people: &people,
        joined: &joined,
        listed: lookups.list.channels(),
        confirmed: None,
        valid_channel: parsed.wants_channel() && valid_channel_input(&snapshot, parsed.text()),
        channels_pending: lookups.list.loading(),
    };
    let rows = rows(&parsed, scope, &sources);
    vec![
        EngineToUi::OpenResults {
            command_id: command_id.clone(),
            network_id,
            query,
            rows,
            pending: sources.channels_pending,
        },
        EngineToUi::CommandResult { id: command_id },
    ]
}

/// Sends `LIST` when the cached list is missing or stale; never on a network that searches by
/// mask instead.
fn start_list(
    running: &mut RunningNetwork,
    snapshot: &papo::State,
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
) {
    if !running.model.is_online()
        || searches_by_mask(snapshot.isupport().elist())
        || !running.open_lookups.list.claim(papo::time::now())
    {
        return;
    }
    let client = running.client.clone();
    let landing = Landing::new(running, state, outbound);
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

/// Where a lookup's answer goes once the server replies: the same connection, if it is still
/// the running one.
struct Landing {
    state: Arc<Mutex<RuntimeState>>,
    outbound: mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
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
        }
    }

    fn land(&self, apply: impl FnOnce(&mut OpenLookups)) {
        let mut guard = lock(&self.state);
        let Some(running) = guard
            .network
            .as_mut()
            .filter(|running| running.instance == self.instance)
        else {
            return;
        };
        apply(&mut running.open_lookups);
        let network_id = running.model.id();
        drop(guard);
        let _ = self
            .outbound
            .send(EngineToUi::OpenSourcesChanged { network_id });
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

use std::sync::{Arc, Mutex};

use super::{RuntimeState, lock, rejected_command, valid_channel_input};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId, OpenScope,
    open_panel::{JoinedChannel, Person, Query, Sources, rows},
    state::{NetworkModel, is_own_nick},
};

/// Answers one open-panel search from what the engine knows (design 42).
pub(super) fn search(
    state: &Arc<Mutex<RuntimeState>>,
    command_id: String,
    network_id: NetworkId,
    query: String,
    scope: OpenScope,
) -> Vec<EngineToUi> {
    let guard = lock(state);
    let Some(running) = guard
        .network
        .as_ref()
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
    let joined = joined_channels(&running.model);
    let sources = Sources {
        people: &people,
        joined: &joined,
        listed: &[],
        confirmed: None,
        valid_channel: parsed.wants_channel() && valid_channel_input(&snapshot, parsed.text()),
        channels_pending: false,
    };
    let rows = rows(&parsed, scope, &sources);
    vec![
        EngineToUi::OpenResults {
            command_id: command_id.clone(),
            network_id,
            query,
            rows,
            pending: false,
        },
        EngineToUi::CommandResult { id: command_id },
    ]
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

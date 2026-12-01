use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use super::{RuntimeState, lock, rejected_command, valid_channel_input, valid_nick_input};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId, OpenScope,
    open_lookups::{channel_search_mask, searches_by_mask},
    open_panel::{JoinedChannel, Person, Query, Sources, rows},
    state::{NetworkModel, is_own_nick},
};
use lookups::{Landing, list_matching, start_list, start_paused_lookup, who};

mod lookups;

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
    let by_mask = searches_by_mask(snapshot.isupport().elist());
    let panel = scope == OpenScope::Panel;
    let mask = channel_search_mask(parsed.term()).filter(|_| panel && by_mask);
    let landing = Landing::new(running, state, outbound);
    if panel && !by_mask {
        start_list(running, &landing);
    }
    start_paused_lookup(running, &landing, nick.clone(), |all| &mut all.nicks, who);
    start_paused_lookup(
        running,
        &landing,
        mask.clone(),
        |all| &mut all.channel_searches,
        list_matching,
    );
    let joined = joined_channels(&running.model);
    let lookups = &running.open_lookups;
    let (listed, channels_pending) = if by_mask {
        let searched = mask.as_deref();
        (
            searched
                .and_then(|mask| lookups.channel_searches.answer(mask))
                .map_or(&[][..], Vec::as_slice),
            searched.is_some_and(|mask| lookups.channel_searches.pending(mask)),
        )
    } else {
        (lookups.list.channels(), lookups.list.loading())
    };
    let sources = Sources {
        people: &people,
        joined: &joined,
        listed,
        confirmed: lookups.nicks.answer(parsed.term()).cloned().flatten(),
        valid_channel: parsed.wants_channel() && valid_channel_input(&snapshot, parsed.text()),
        channels_pending,
    };
    let pending = channels_pending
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

use std::{
    collections::HashSet,
    sync::{Arc, Mutex},
};

use tokio::sync::mpsc;

use super::{
    RunningNetwork, RuntimeState, lock, rejected_command, valid_channel_input, valid_nick_input,
};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId, OpenScope,
    open_lookups::{OpenLookups, channel_search_mask, searches_by_mask},
    open_panel::{JoinedChannel, ListedChannel, Member, Person, Query, Sources, rows},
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
    let members = if parsed.is_empty() {
        channel_members(&running.model, &snapshot)
    } else {
        Vec::new()
    };
    let nick = parsed.nick_to_check(&people, valid_nick_input(&snapshot, parsed.text()));
    let channels = ChannelSource::new(&snapshot, &parsed);
    let landing = Landing::new(running, state, outbound);
    start_paused_lookup(running, &landing, nick.clone(), |all| &mut all.nicks, who);
    if scope == OpenScope::Panel {
        channels.start(running, &landing);
    }
    let joined = joined_channels(&running.model);
    let lookups = &running.open_lookups;
    let (listed, channels_pending) = channels.read(lookups);
    let sources = Sources {
        people: &people,
        members: &members,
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

/// Where a search's listed channels come from.
enum ChannelSource {
    /// The network's whole list.
    List,
    /// A network searched by mask: the typed term's search, if the term can be searched.
    Search(Option<String>),
}

impl ChannelSource {
    fn new(state: &papo::State, query: &Query<'_>) -> Self {
        if searches_by_mask(state.isupport().elist()) {
            Self::Search(channel_search_mask(query.term()))
        } else {
            Self::List
        }
    }

    fn start(&self, running: &mut RunningNetwork, landing: &Landing) {
        match self {
            Self::List => start_list(running, landing),
            Self::Search(mask) => start_paused_lookup(
                running,
                landing,
                mask.clone(),
                |all| &mut all.channel_searches,
                list_matching,
            ),
        }
    }

    /// The channels to rank, and whether a lookup could still add to them.
    fn read<'a>(&self, lookups: &'a OpenLookups) -> (&'a [ListedChannel], bool) {
        match self {
            Self::List => (lookups.list.channels(), lookups.list.loading()),
            Self::Search(mask) => (
                mask.as_deref()
                    .and_then(|mask| lookups.channel_searches.answer(mask))
                    .map_or(&[][..], Vec::as_slice),
                mask.as_deref()
                    .is_some_and(|mask| lookups.channel_searches.pending(mask)),
            ),
        }
    }
}

/// Past DM peers, then members of joined channels, then watched peers; never this account.
fn known_people(model: &NetworkModel, state: &papo::State) -> Vec<Person> {
    let mut watched = state.monitored().cloned().collect::<Vec<_>>();
    watched.sort();
    model
        .direct_peers()
        .into_iter()
        .chain(member_nicks(state))
        .chain(watched)
        .filter(|nick| !is_own_nick(state, nick.as_str()))
        .map(|nick| person(model, state, &nick))
        .collect()
}

/// Members of joined channels with what an empty query ranks them by; never this account.
fn channel_members(model: &NetworkModel, state: &papo::State) -> Vec<Member> {
    let casemapping = crate::name_key::casemapping(state);
    let open_directs = model
        .shown_direct_peers()
        .iter()
        .map(|nick| casemapping.fold(nick.as_str()).into_owned())
        .collect::<HashSet<_>>();
    let last_spoke = model.last_spoke_ms(state);
    member_nicks(state)
        .into_iter()
        .filter(|nick| !is_own_nick(state, nick.as_str()))
        .map(|nick| {
            let folded = casemapping.fold(nick.as_str());
            Member {
                direct_open: open_directs.contains(&*folded),
                last_spoke_ms: last_spoke.get(&*folded).copied(),
                person: person(model, state, &nick),
            }
        })
        .collect()
}

fn member_nicks(state: &papo::State) -> Vec<papo::Nick> {
    let mut members = state
        .channels()
        .flat_map(|channel| channel.members().map(papo::Member::nick))
        .cloned()
        .collect::<Vec<_>>();
    members.sort();
    members.dedup();
    members
}

fn person(model: &NetworkModel, state: &papo::State, nick: &papo::Nick) -> Person {
    Person {
        presence: model.person_presence(state, nick),
        bot: crate::direct_peer::bot(state, nick, false),
        nick: nick.to_string(),
    }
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

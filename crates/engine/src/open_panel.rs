//! The open-a-conversation panel's rows, ranked from what the engine knows (design 42).

use std::{borrow::Cow, collections::HashSet};

use crate::{BufferId, OpenRow, OpenScope, PeerPresence};

pub(crate) const ROW_LIMIT: usize = 50;
const EMPTY_QUERY_PEOPLE: usize = 5;
const MIN_CHECKED_NICK: usize = 2;

/// A person the panel can offer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Person {
    pub(crate) nick: String,
    pub(crate) presence: Option<PeerPresence>,
    pub(crate) bot: bool,
}

/// A member of a joined channel, as the empty query weighs them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Member {
    pub(crate) person: Person,
    /// Their DM is in the sidebar, where the switcher already reaches them.
    pub(crate) direct_open: bool,
    /// Their latest line the engine holds, in Unix milliseconds.
    pub(crate) last_spoke_ms: Option<i64>,
}

/// A channel from the server's list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct ListedChannel {
    pub(crate) name: String,
    pub(crate) topic: Option<String>,
    pub(crate) users: u32,
}

impl ListedChannel {
    pub(crate) fn from_entry(entry: papo::ListEntry) -> Self {
        Self {
            name: entry.name.to_string(),
            topic: listed_topic(entry.topic),
            users: u32::try_from(entry.members_count).unwrap_or(u32::MAX),
        }
    }
}

/// Drops the `[+modes] ` some servers put in front of a listed topic, and an empty topic.
fn listed_topic(topic: Option<String>) -> Option<String> {
    let topic = topic?;
    let without_modes = topic
        .strip_prefix("[+")
        .and_then(|rest| rest.split_once(']'))
        .map_or(topic.as_str(), |(_, rest)| rest.trim_start());
    (!without_modes.is_empty()).then(|| without_modes.to_owned())
}

/// A channel this account is in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct JoinedChannel {
    pub(crate) buffer_id: BufferId,
    pub(crate) name: String,
    pub(crate) topic: Option<String>,
    pub(crate) users: u32,
}

/// What one panel search asks for, folded by the server's casemapping.
pub(crate) struct Query<'a> {
    text: &'a str,
    term: String,
    wants_channel: bool,
    casemapping: papo::Casemapping,
    chantypes: &'a str,
}

impl<'a> Query<'a> {
    pub(crate) fn new(text: &'a str, chantypes: &'a str, casemapping: papo::Casemapping) -> Self {
        let text = text.trim();
        let wants_channel = text.starts_with(|first| chantypes.contains(first));
        let term = casemapping
            .fold(without_prefix(text, chantypes))
            .into_owned();
        Self {
            text,
            term,
            wants_channel,
            casemapping,
            chantypes,
        }
    }

    pub(crate) const fn text(&self) -> &'a str {
        self.text
    }

    pub(crate) fn term(&self) -> &str {
        &self.term
    }

    pub(crate) const fn wants_channel(&self) -> bool {
        self.wants_channel
    }

    /// Nothing typed: the panel suggests who is around instead of matching.
    pub(crate) const fn is_empty(&self) -> bool {
        self.text.is_empty()
    }

    pub(crate) fn fold<'t>(&self, text: &'t str) -> Cow<'t, str> {
        self.casemapping.fold(text)
    }

    fn matches_person(&self, nick: &str) -> bool {
        self.fold(nick).contains(&*self.term)
    }

    /// The folded nick to ask the server about: typed text of two or more characters that the
    /// server would accept as a nick and that matches nobody known here.
    pub(crate) fn nick_to_check(&self, people: &[Person], valid_nick: bool) -> Option<String> {
        (!self.wants_channel
            && valid_nick
            && self.text.chars().count() >= MIN_CHECKED_NICK
            && !people
                .iter()
                .any(|person| self.matches_person(&person.nick)))
        .then(|| self.term.clone())
    }

    fn matches_channel(&self, name: &str, topic: Option<&str>) -> bool {
        self.fold(without_prefix(name, self.chantypes))
            .contains(&*self.term)
            || topic.is_some_and(|topic| self.fold(topic).contains(&*self.term))
    }

    fn starts_channel(&self, name: &str) -> bool {
        self.fold(without_prefix(name, self.chantypes))
            .starts_with(&*self.term)
    }

    fn names(&self, name: &str) -> bool {
        self.fold(name) == self.fold(self.text)
    }
}

fn without_prefix<'t>(text: &'t str, chantypes: &str) -> &'t str {
    text.trim_start_matches(|character| chantypes.contains(character))
}

/// Everything one search ranks.
pub(crate) struct Sources<'a> {
    /// Known people in source order: past DMs, members, watched peers; own nick excluded.
    pub(crate) people: &'a [Person],
    /// Members of joined channels, own nick excluded; read only for an empty query.
    pub(crate) members: &'a [Member],
    pub(crate) joined: &'a [JoinedChannel],
    pub(crate) listed: &'a [ListedChannel],
    /// The typed nick, once the server confirmed it.
    pub(crate) confirmed: Option<Person>,
    /// The typed text is a channel name the server would accept.
    pub(crate) valid_channel: bool,
    /// A channel lookup that could still list the typed name is waiting or in flight.
    pub(crate) channels_pending: bool,
}

pub(crate) fn rows(query: &Query<'_>, scope: OpenScope, sources: &Sources<'_>) -> Vec<OpenRow> {
    if scope == OpenScope::Switcher && query.text().is_empty() {
        return Vec::new();
    }
    let people = if query.wants_channel() {
        Vec::new()
    } else if query.is_empty() {
        online_member_rows(query, sources.members)
    } else {
        people_rows(query, sources.people)
    };
    let channels = if scope == OpenScope::Panel || query.wants_channel() {
        channel_rows(query, scope, sources)
    } else {
        Vec::new()
    };
    let typed = typed_rows(query, sources, &people);
    let room = ROW_LIMIT.saturating_sub(typed.len());
    people
        .into_iter()
        .chain(channels)
        .take(room)
        .chain(typed)
        .collect()
}

fn people_rows(query: &Query<'_>, people: &[Person]) -> Vec<OpenRow> {
    let mut seen = HashSet::new();
    people
        .iter()
        .filter(|person| seen.insert(query.fold(&person.nick).into_owned()))
        .filter(|person| query.matches_person(&person.nick))
        .take(ROW_LIMIT)
        .map(person_row)
        .collect()
}

/// Online channel members without an open DM, who spoke last first, then by nick.
fn online_member_rows(query: &Query<'_>, members: &[Member]) -> Vec<OpenRow> {
    let mut online = members
        .iter()
        .filter(|member| {
            !member.direct_open && member.person.presence == Some(PeerPresence::Online)
        })
        .collect::<Vec<_>>();
    online.sort_by(|first, second| {
        second
            .last_spoke_ms
            .cmp(&first.last_spoke_ms)
            .then_with(|| {
                query
                    .fold(&first.person.nick)
                    .cmp(&query.fold(&second.person.nick))
            })
    });
    online
        .into_iter()
        .take(EMPTY_QUERY_PEOPLE)
        .map(|member| person_row(&member.person))
        .collect()
}

fn person_row(person: &Person) -> OpenRow {
    OpenRow::Person {
        nick: person.nick.clone(),
        presence: person.presence,
        bot: person.bot,
    }
}

fn channel_rows(query: &Query<'_>, scope: OpenScope, sources: &Sources<'_>) -> Vec<OpenRow> {
    let joined_names = sources
        .joined
        .iter()
        .map(|channel| query.fold(&channel.name).into_owned())
        .collect::<HashSet<_>>();
    let listed = sources
        .listed
        .iter()
        .filter(|channel| !joined_names.contains(&*query.fold(&channel.name)))
        .filter(|channel| query.matches_channel(&channel.name, channel.topic.as_deref()))
        .map(|channel| {
            let row = OpenRow::Channel {
                name: channel.name.clone(),
                topic: channel.topic.clone(),
                users: channel.users,
            };
            (row, channel.name.as_str(), channel.users)
        });
    let show_joined = scope == OpenScope::Panel && !query.term().is_empty();
    let joined = sources
        .joined
        .iter()
        .filter(|_| show_joined)
        .filter(|channel| query.matches_channel(&channel.name, channel.topic.as_deref()))
        .map(|channel| {
            let row = OpenRow::Joined {
                name: channel.name.clone(),
                topic: channel.topic.clone(),
                buffer_id: channel.buffer_id,
            };
            (row, channel.name.as_str(), channel.users)
        });
    let mut ranked = listed.chain(joined).collect::<Vec<_>>();
    ranked.sort_by(
        |(_, first_name, first_users), (_, second_name, second_users)| {
            query
                .starts_channel(second_name)
                .cmp(&query.starts_channel(first_name))
                .then_with(|| second_users.cmp(first_users))
                .then_with(|| query.fold(first_name).cmp(&query.fold(second_name)))
        },
    );
    ranked.into_iter().map(|(row, ..)| row).collect()
}

fn typed_rows(query: &Query<'_>, sources: &Sources<'_>, people: &[OpenRow]) -> Vec<OpenRow> {
    let listed_already = people
        .iter()
        .any(|row| matches!(row, OpenRow::Person { nick, .. } if query.names(nick)));
    let confirmed = sources
        .confirmed
        .as_ref()
        .filter(|person| !query.wants_channel() && !listed_already && query.names(&person.nick))
        .map(person_row);
    let new_channel = (query.wants_channel()
        && !query.term().is_empty()
        && sources.valid_channel
        && !sources.channels_pending
        && !sources
            .listed
            .iter()
            .map(|channel| channel.name.as_str())
            .chain(sources.joined.iter().map(|channel| channel.name.as_str()))
            .any(|name| query.names(name)))
    .then(|| OpenRow::NewChannel {
        name: query.text().to_owned(),
    });
    confirmed.into_iter().chain(new_channel).collect()
}

#[cfg(test)]
mod tests {
    use super::{
        JoinedChannel, ListedChannel, Member, Person, Query, ROW_LIMIT, Sources, listed_topic, rows,
    };
    use crate::{BufferId, OpenRow, OpenScope, PeerPresence};

    fn person(nick: &str, presence: Option<PeerPresence>) -> Person {
        Person {
            nick: nick.into(),
            presence,
            bot: false,
        }
    }

    const fn member(person: Person, direct_open: bool, last_spoke_ms: Option<i64>) -> Member {
        Member {
            person,
            direct_open,
            last_spoke_ms,
        }
    }

    fn listed(name: &str, users: u32, topic: &str) -> ListedChannel {
        ListedChannel {
            name: name.into(),
            topic: Some(topic.into()),
            users,
        }
    }

    fn joined(id: u64, name: &str, users: u32, topic: &str) -> JoinedChannel {
        JoinedChannel {
            buffer_id: BufferId(id),
            name: name.into(),
            topic: Some(topic.into()),
            users,
        }
    }

    struct Network {
        people: Vec<Person>,
        joined: Vec<JoinedChannel>,
        listed: Vec<ListedChannel>,
        members: Vec<Member>,
    }

    impl Network {
        /// The mockup's weblounge.org: four joined channels, a server list, DMs and members.
        fn weblounge() -> Self {
            Self {
                people: vec![
                    person("pgray", Some(PeerPresence::Online)),
                    Person {
                        bot: true,
                        ..person("bender", Some(PeerPresence::Online))
                    },
                    person("mika", Some(PeerPresence::Offline)),
                    person("dana", Some(PeerPresence::Away)),
                    person("alice", Some(PeerPresence::Online)),
                    person("nico", Some(PeerPresence::Online)),
                    person("Pgray", Some(PeerPresence::Online)),
                ],
                members: vec![
                    member(person("pgray", Some(PeerPresence::Online)), true, Some(900)),
                    member(
                        person("mika", Some(PeerPresence::Offline)),
                        false,
                        Some(800),
                    ),
                    member(person("dana", Some(PeerPresence::Away)), false, Some(700)),
                    member(person("quinn", None), false, Some(600)),
                    member(person("zoe", Some(PeerPresence::Online)), false, None),
                    member(person("alice", Some(PeerPresence::Online)), false, None),
                    member(
                        Person {
                            bot: true,
                            ..person("bender", Some(PeerPresence::Online))
                        },
                        false,
                        Some(300),
                    ),
                    member(person("Carl", Some(PeerPresence::Online)), false, None),
                    member(person("nico", Some(PeerPresence::Online)), false, Some(500)),
                    member(person("bob", Some(PeerPresence::Online)), false, None),
                ],
                joined: vec![
                    joined(2, "#lounge", 24, "the living room"),
                    joined(3, "#weblounge", 18, "the client, the server, the lounge"),
                ],
                listed: vec![
                    listed("#lounge", 24, "the living room"),
                    listed("#weblounge", 18, "the client, the server, the lounge"),
                    listed("#nix", 12, "nix, nixos, flakes, despair"),
                    listed("#music", 15, "what's playing right now"),
                    listed("#nightowls", 3, "after midnight"),
                    listed("#games", 11, "board, video, other"),
                ],
            }
        }

        fn sources(&self) -> Sources<'_> {
            Sources {
                people: &self.people,
                members: &self.members,
                joined: &self.joined,
                listed: &self.listed,
                confirmed: None,
                valid_channel: true,
                channels_pending: false,
            }
        }
    }

    fn search(text: &str, scope: OpenScope, sources: &Sources<'_>) -> Vec<OpenRow> {
        rows(
            &Query::new(text, "#", papo::Casemapping::default()),
            scope,
            sources,
        )
    }

    fn labels(rows: &[OpenRow]) -> Vec<String> {
        rows.iter()
            .map(|row| match row {
                OpenRow::Person { nick, .. } => format!("@{nick}"),
                OpenRow::Channel { name, .. } => name.clone(),
                OpenRow::Joined { name, .. } => format!("joined {name}"),
                OpenRow::NewChannel { name } => format!("new {name}"),
            })
            .collect()
    }

    #[test]
    fn an_empty_query_shows_five_online_members_without_a_dm_then_unjoined_channels() {
        let network = Network::weblounge();

        assert_eq!(
            labels(&search("", OpenScope::Panel, &network.sources())),
            [
                "@nico",
                "@bender",
                "@alice",
                "@bob",
                "@Carl",
                "#music",
                "#nix",
                "#games",
                "#nightowls"
            ]
        );
    }

    #[test]
    fn a_query_matches_nicks_names_and_topics_with_name_prefixes_first() {
        let network = Network::weblounge();

        assert_eq!(
            labels(&search("ni", OpenScope::Panel, &network.sources())),
            ["@nico", "#nix", "#nightowls"]
        );
        assert_eq!(
            labels(&search("a", OpenScope::Panel, &network.sources())),
            [
                "@pgray",
                "@mika",
                "@dana",
                "@alice",
                "#music",
                "#nix",
                "#games",
                "#nightowls"
            ]
        );
        assert_eq!(
            labels(&search("lounge", OpenScope::Panel, &network.sources())),
            ["joined #lounge", "joined #weblounge"]
        );
        assert_eq!(
            labels(&search("PLAYING", OpenScope::Panel, &network.sources())),
            ["#music"]
        );
    }

    #[test]
    fn a_channel_query_lists_channels_only_and_offers_a_new_one_when_none_has_the_name() {
        let network = Network::weblounge();

        assert_eq!(
            labels(&search("#knitting", OpenScope::Panel, &network.sources())),
            ["new #knitting"]
        );
        assert_eq!(
            labels(&search("#NIX", OpenScope::Panel, &network.sources())),
            ["#nix"]
        );
        assert_eq!(
            labels(&search("#lounge", OpenScope::Panel, &network.sources())),
            ["joined #lounge", "joined #weblounge"]
        );
    }

    #[test]
    fn no_new_channel_while_a_lookup_could_still_list_it_or_for_an_invalid_name() {
        let network = Network::weblounge();
        let pending = Sources {
            channels_pending: true,
            ..network.sources()
        };
        let invalid = Sources {
            valid_channel: false,
            ..network.sources()
        };

        assert!(search("#knitting", OpenScope::Panel, &pending).is_empty());
        assert!(search("#knitting", OpenScope::Panel, &invalid).is_empty());
        assert_eq!(
            labels(&search("#", OpenScope::Panel, &network.sources())),
            ["#music", "#nix", "#games", "#nightowls"]
        );
    }

    #[test]
    fn a_confirmed_nick_is_an_ordinary_person_row_after_the_matches() {
        let network = Network::weblounge();
        let confirmed = Sources {
            confirmed: Some(person("carol", Some(PeerPresence::Away))),
            ..network.sources()
        };

        assert_eq!(
            search("Carol", OpenScope::Panel, &confirmed),
            [OpenRow::Person {
                nick: "carol".into(),
                presence: Some(PeerPresence::Away),
                bot: false,
            }]
        );
        assert!(search("caro", OpenScope::Panel, &confirmed).is_empty());
        let known = Sources {
            confirmed: Some(person("nico", Some(PeerPresence::Online))),
            ..network.sources()
        };
        assert_eq!(labels(&search("nico", OpenScope::Panel, &known)), ["@nico"]);
    }

    #[test]
    fn the_switcher_scope_offers_people_and_hash_channels_but_never_joined_ones() {
        let network = Network::weblounge();

        assert_eq!(
            labels(&search("ni", OpenScope::Switcher, &network.sources())),
            ["@nico"]
        );
        assert_eq!(
            labels(&search("#ni", OpenScope::Switcher, &network.sources())),
            ["#nix", "#nightowls", "new #ni"]
        );
        assert_eq!(
            labels(&search("#lounge", OpenScope::Switcher, &network.sources())),
            Vec::<String>::new()
        );
        assert!(search("", OpenScope::Switcher, &network.sources()).is_empty());
    }

    #[test]
    fn rows_stop_at_the_limit_but_keep_the_typed_rows() {
        let listed = (0..120)
            .map(|index| listed(&format!("#room{index}"), index, "busy"))
            .collect::<Vec<_>>();
        let sources = Sources {
            people: &[],
            members: &[],
            joined: &[],
            listed: &listed,
            confirmed: None,
            valid_channel: true,
            channels_pending: false,
        };

        let found = labels(&search("#room", OpenScope::Panel, &sources));

        assert_eq!(found.len(), ROW_LIMIT);
        assert_eq!(found[0], "#room119");
        assert_eq!(found[ROW_LIMIT - 2], "#room71");
        assert_eq!(found[ROW_LIMIT - 1], "new #room");
    }

    #[test]
    fn only_a_valid_nick_that_matches_nobody_known_is_checked() {
        let network = Network::weblounge();
        let check = |text: &str, valid: bool| {
            Query::new(text, "#", papo::Casemapping::default())
                .nick_to_check(&network.people, valid)
        };

        assert_eq!(check(" Carol ", true), Some("carol".into()));
        assert_eq!(check("ni", true), None);
        assert_eq!(check("c", true), None);
        assert_eq!(check("#carol", true), None);
        assert_eq!(check("carol", false), None);
    }

    #[test]
    fn listed_topics_lose_the_mode_prefix_and_empty_ones_disappear() {
        assert_eq!(
            listed_topic(Some("[+nt] rust, but kinder".into())),
            Some("rust, but kinder".into())
        );
        assert_eq!(listed_topic(Some("[+nt]".into())), None);
        assert_eq!(listed_topic(Some(String::new())), None);
        assert_eq!(
            listed_topic(Some("[draft] plans".into())),
            Some("[draft] plans".into())
        );
        assert_eq!(listed_topic(None), None);
    }
}

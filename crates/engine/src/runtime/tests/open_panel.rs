use std::time::Duration;

use papo_testing::Wire;
use tokio::sync::mpsc::UnboundedReceiver;

use super::{Runtime, joined_room_runtime_with, lock, set_harness_device_online};
use crate::{
    EngineMessageKey, EngineRequest, EngineRequestEnvelope, EngineToUi, NetworkId, OpenRow,
    OpenScope, PeerPresence, paused_lookups::TYPING_PAUSE, state::DirectAvailability,
};

/// About 80 words a minute.
const HUMAN_KEYSTROKE: Duration = Duration::from_millis(150);

fn search(runtime: &Runtime, query: &str, scope: OpenScope) -> Vec<EngineToUi> {
    runtime.request(EngineRequestEnvelope {
        id: format!("search {query}"),
        request: EngineRequest::SearchOpen {
            network_id: NetworkId(1),
            query: query.into(),
            scope,
        },
    })
}

fn rows(runtime: &Runtime, query: &str) -> Vec<OpenRow> {
    answer(runtime, query, OpenScope::Panel).0
}

/// The rows and the pending flag one search answers with.
fn answer(runtime: &Runtime, query: &str, scope: OpenScope) -> (Vec<OpenRow>, bool) {
    match &search(runtime, query, scope)[..] {
        [
            EngineToUi::OpenResults {
                query: echoed,
                rows,
                pending,
                ..
            },
            EngineToUi::CommandResult { .. },
        ] if echoed == query => (rows.clone(), *pending),
        other => panic!("expected open results, got {other:?}"),
    }
}

fn listed(name: &str, topic: Option<&str>, users: u32) -> OpenRow {
    OpenRow::Channel {
        name: name.into(),
        topic: topic.map(Into::into),
        users,
    }
}

/// Answers the panel's `LIST` with `entries` (`#name users :topic`) and waits for the panel to
/// hear about it.
async fn answer_list(
    wire: &mut Wire,
    receiver: &mut UnboundedReceiver<EngineToUi>,
    entries: &[&str],
) {
    assert_eq!(wire.next_sent().await, "LIST");
    for entry in entries {
        wire.server(format!(":offline.test 322 weblounge {entry}"))
            .await;
    }
    wire.server(":offline.test 323 weblounge :End of LIST")
        .await;
    sources_changed(receiver).await;
}

async fn sources_changed(receiver: &mut UnboundedReceiver<EngineToUi>) {
    loop {
        match receiver.recv().await {
            Some(EngineToUi::OpenSourcesChanged { .. }) => return,
            Some(_) => {}
            None => panic!("engine output closed before the lookup landed"),
        }
    }
}

/// Sends a marker after letting spawned lookups run: anything they sent would come first.
async fn expect_marker_next(runtime: &Runtime, wire: &mut Wire) {
    tokio::task::yield_now().await;
    let client = lock(&runtime.state)
        .network
        .as_ref()
        .expect("network remains active")
        .client
        .clone();
    client
        .send_raw(papo::Line::new("PING").param("marker"))
        .await
        .expect("marker is sent");
    assert_eq!(wire.next_sent().await, "PING marker");
}

fn person(nick: &str, presence: Option<PeerPresence>) -> OpenRow {
    OpenRow::Person {
        nick: nick.into(),
        presence,
        bot: false,
    }
}

fn open_direct(runtime: &Runtime, nick: &str) {
    let mut state = lock(&runtime.state);
    let running = state.network.as_mut().expect("network remains active");
    let snapshot = running.client.snapshot();
    let nick = snapshot
        .name_rules()
        .expect("registration taught the name rules")
        .nick(nick);
    running
        .model
        .open_direct(nick, DirectAvailability::Pending, &snapshot);
}

#[tokio::test]
async fn a_query_matches_past_dms_before_members_and_never_the_own_nick() {
    let (runtime, _receiver, _wire, _room) =
        joined_room_runtime_with(&["neo!n@host", "mel!m@host"]).await;
    open_direct(&runtime, "zed");

    assert_eq!(
        rows(&runtime, "E"),
        [
            person("zed", None),
            person("mel", None),
            person("neo", None)
        ]
    );
    assert_eq!(rows(&runtime, "NE"), [person("neo", None)]);
}

/// `#lounge` with its members' presence and lines delivered through the engine.
struct Lounge {
    client: papo::Client,
    events: papo::Events,
    wire: Wire,
    runtime: Runtime,
    _receiver: UnboundedReceiver<EngineToUi>,
}

impl Lounge {
    async fn joined(names: &str) -> Self {
        let (client, mut events, mut wire) = super::wire(
            papo::Client::builder("irc://offline.test", "weblounge").autojoin(["#lounge"]),
        );
        wire.register(&["message-tags", "server-time", "away-notify"])
            .await;
        _ = super::next_matching(&mut events, |event| {
            matches!(event, papo::Event::Connected(_))
        })
        .await;
        let (state, outbound, receiver) = super::harness(client.clone());
        let mut lounge = Self {
            client,
            events,
            wire,
            runtime: Runtime { state, outbound },
            _receiver: receiver,
        };
        lounge
            .deliver(":weblounge!u@host JOIN #lounge", |event| {
                matches!(event, papo::Event::Joined(_))
            })
            .await;
        lounge
            .wire
            .server(format!(
                ":offline.test 353 weblounge = #lounge :weblounge {names}"
            ))
            .await;
        lounge
            .deliver(
                ":offline.test 366 weblounge #lounge :End of NAMES",
                |event| matches!(event, papo::Event::ChannelSynced(_)),
            )
            .await;
        lounge
    }

    async fn deliver(&mut self, line: &str, wanted: impl Fn(&papo::Event) -> bool) {
        self.wire.server(line).await;
        let event = super::next_matching(&mut self.events, wanted).await;
        super::process_event(
            &self.runtime.state,
            &self.runtime.outbound,
            &self.client,
            1,
            event,
        );
    }
}

#[tokio::test]
async fn an_empty_query_offers_online_members_without_a_dm_who_spoke_last_first() {
    let mut lounge = Lounge::joined("zed bob carol alice erin dana").await;
    for line in [
        ":zed!u@host AWAY",
        ":bob!u@host AWAY",
        ":carol!u@host AWAY",
        ":alice!u@host AWAY",
        ":erin!u@host AWAY",
        ":dana!u@host AWAY :lunch",
    ] {
        lounge
            .deliver(line, |event| matches!(event, papo::Event::AwayChanged(_)))
            .await;
    }
    for line in [
        "@time=2026-12-01T10:00:00.000Z :erin!u@host PRIVMSG #lounge :morning",
        "@time=2026-12-01T10:05:00.000Z :carol!u@host PRIVMSG #lounge :coffee?",
        "@time=2026-12-01T10:06:00.000Z :dana!u@host PRIVMSG #lounge :later",
        "@time=2026-12-01T10:07:00.000Z :zed!u@host PRIVMSG #lounge :brb",
    ] {
        lounge
            .deliver(line, |event| matches!(event, papo::Event::Message(_)))
            .await;
    }
    open_direct(&lounge.runtime, "zed");

    let online = |nick: &str| person(nick, Some(PeerPresence::Online));
    assert_eq!(
        rows(&lounge.runtime, ""),
        [
            online("carol"),
            online("erin"),
            online("alice"),
            online("bob")
        ]
    );
    assert_eq!(rows(&lounge.runtime, "z"), [online("zed")]);
}

#[tokio::test]
async fn a_joined_channel_appears_only_for_a_query_and_opens_its_buffer() {
    let (runtime, mut receiver, mut wire, room) = joined_room_runtime_with(&[]).await;

    assert!(rows(&runtime, "").is_empty());
    answer_list(&mut wire, &mut receiver, &["#room 1 :"]).await;
    assert!(rows(&runtime, "").is_empty());
    assert_eq!(
        rows(&runtime, "#room"),
        [OpenRow::Joined {
            name: "#room".into(),
            topic: None,
            buffer_id: room,
        }]
    );
    assert_eq!(
        rows(&runtime, "#garden"),
        [OpenRow::NewChannel {
            name: "#garden".into()
        }]
    );
}

#[tokio::test]
async fn another_network_is_refused() {
    let (runtime, _receiver, _wire, _room) = joined_room_runtime_with(&[]).await;

    let answer = runtime.request(EngineRequestEnvelope {
        id: "elsewhere".into(),
        request: EngineRequest::SearchOpen {
            network_id: NetworkId(9),
            query: "nico".into(),
            scope: OpenScope::Panel,
        },
    });

    assert!(matches!(
        &answer[..],
        [EngineToUi::CommandRejected {
            message_key: EngineMessageKey::NetworkNotFound,
            ..
        }]
    ));
}

#[tokio::test]
async fn two_panel_opens_within_the_window_send_one_list() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;

    assert!(matches!(
        &search(&runtime, "", OpenScope::Panel)[0],
        EngineToUi::OpenResults { pending: true, rows, .. } if rows.is_empty()
    ));
    answer_list(
        &mut wire,
        &mut receiver,
        &[
            "#room 1 :",
            "#nix 12 :[+nt] flakes",
            "#music 15 :what's playing right now",
        ],
    )
    .await;

    let listed_rows = [
        listed("#music", Some("what's playing right now"), 15),
        listed("#nix", Some("flakes"), 12),
    ];
    assert_eq!(rows(&runtime, ""), listed_rows);
    assert_eq!(rows(&runtime, "#nix"), [listed("#nix", Some("flakes"), 12)]);
    assert_eq!(rows(&runtime, ""), listed_rows);
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test]
async fn the_switcher_never_lists_channels() {
    let (runtime, _receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;

    let answer = search(&runtime, "#nix", OpenScope::Switcher);

    assert!(matches!(
        &answer[0],
        EngineToUi::OpenResults { pending: false, rows, .. }
            if rows == &[OpenRow::NewChannel { name: "#nix".into() }]
    ));
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test]
async fn a_failed_list_ends_the_wait_and_is_not_asked_again_at_once() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;
    _ = search(&runtime, "", OpenScope::Panel);
    assert_eq!(wire.next_sent().await, "LIST");

    wire.server(":offline.test 263 weblounge LIST :Server load is temporarily too heavy")
        .await;
    sources_changed(&mut receiver).await;

    assert!(matches!(
        &search(&runtime, "#nix", OpenScope::Panel)[0],
        EngineToUi::OpenResults { pending: false, rows, .. }
            if rows == &[OpenRow::NewChannel { name: "#nix".into() }]
    ));
    expect_marker_next(&runtime, &mut wire).await;
}

/// Searches after each keystroke of `text`, `gap` apart.
async fn type_slowly(runtime: &Runtime, text: &str, scope: OpenScope, gap: Duration) {
    for end in 1..=text.len() {
        _ = search(runtime, &text[..end], scope);
        tokio::time::advance(gap).await;
    }
}

/// Answers `WHO mask`, reporting the nick and its `H`/`G` flag when someone has it.
async fn answer_who(wire: &mut Wire, mask: &str, found: Option<(&str, char)>) {
    if let Some((nick, flag)) = found {
        wire.server(format!(
            ":offline.test 352 weblounge * ~{nick} cloak.example offline.test {nick} {flag} :0 {nick}"
        ))
        .await;
    }
    wire.server(format!(
        ":offline.test 315 weblounge {mask} :End of WHO list"
    ))
    .await;
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn typing_an_unknown_ten_character_nick_at_human_speed_sends_one_who() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&["nico!n@host"]).await;

    type_slowly(&runtime, "carolinexy", OpenScope::Panel, HUMAN_KEYSTROKE).await;
    tokio::time::advance(TYPING_PAUSE).await;

    answer_list(&mut wire, &mut receiver, &[]).await;
    assert_eq!(wire.next_sent().await, "WHO carolinexy");
    assert_eq!(
        answer(&runtime, "carolinexy", OpenScope::Panel),
        (Vec::new(), true)
    );
    answer_who(&mut wire, "carolinexy", None).await;
    sources_changed(&mut receiver).await;
    assert_eq!(
        answer(&runtime, "carolinexy", OpenScope::Panel),
        (Vec::new(), false)
    );
    tokio::time::advance(TYPING_PAUSE).await;
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn the_latest_nick_waits_its_turn_and_each_answer_keeps_to_its_own_nick() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;
    _ = search(&runtime, "carol", OpenScope::Switcher);
    tokio::time::advance(TYPING_PAUSE).await;
    assert_eq!(wire.next_sent().await, "WHO carol");

    _ = search(&runtime, "Ruth", OpenScope::Switcher);
    tokio::time::advance(TYPING_PAUSE).await;
    answer_who(&mut wire, "carol", Some(("carol", 'G'))).await;
    assert_eq!(wire.next_sent().await, "WHO ruth");
    sources_changed(&mut receiver).await;

    assert_eq!(
        answer(&runtime, "Ruth", OpenScope::Switcher),
        (Vec::new(), true)
    );
    assert_eq!(
        answer(&runtime, "Carol", OpenScope::Switcher),
        (vec![person("carol", Some(PeerPresence::Away))], false)
    );
    answer_who(&mut wire, "ruth", Some(("Ruth", 'H'))).await;
    sources_changed(&mut receiver).await;
    assert_eq!(
        answer(&runtime, "Ruth", OpenScope::Switcher),
        (vec![person("Ruth", Some(PeerPresence::Online))], false)
    );
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn a_nick_known_here_or_a_cleared_query_asks_nothing() {
    let (runtime, _receiver, mut wire, _room) = joined_room_runtime_with(&["nico!n@host"]).await;

    assert_eq!(
        answer(&runtime, "nic", OpenScope::Switcher),
        (vec![person("nico", None)], false)
    );
    _ = search(&runtime, "carol", OpenScope::Switcher);
    _ = search(&runtime, "", OpenScope::Switcher);
    tokio::time::advance(TYPING_PAUSE * 2).await;

    expect_marker_next(&runtime, &mut wire).await;
}

/// Makes the test server advertise `LIST` mask filters, as Libera does.
async fn advertise_mask_search(runtime: &Runtime, wire: &mut Wire) {
    wire.server(":offline.test 005 weblounge SAFELIST ELIST=CMNTU :are supported by this server")
        .await;
    let client = lock(&runtime.state)
        .network
        .as_ref()
        .expect("network remains active")
        .client
        .clone();
    while client.snapshot().isupport().elist().is_none() {
        tokio::task::yield_now().await;
    }
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn a_network_that_filters_by_mask_is_searched_after_a_pause_and_never_listed_whole() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;
    advertise_mask_search(&runtime, &mut wire).await;

    assert_eq!(answer(&runtime, "", OpenScope::Panel), (Vec::new(), false));
    type_slowly(&runtime, "#rust", OpenScope::Panel, HUMAN_KEYSTROKE).await;
    tokio::time::advance(TYPING_PAUSE).await;

    assert_eq!(wire.next_sent().await, "LIST *rust*");
    assert_eq!(
        answer(&runtime, "#rust", OpenScope::Panel),
        (Vec::new(), true)
    );
    wire.server(":offline.test 322 weblounge #rust 900 :[+nt] the language")
        .await;
    wire.server(":offline.test 322 weblounge #rustaceans 40 :crabs")
        .await;
    wire.server(":offline.test 323 weblounge :End of LIST")
        .await;
    sources_changed(&mut receiver).await;

    assert_eq!(
        answer(&runtime, "#rust", OpenScope::Panel),
        (
            vec![
                listed("#rust", Some("the language"), 900),
                listed("#rustaceans", Some("crabs"), 40),
            ],
            false
        )
    );
    assert_eq!(
        answer(&runtime, "#ru", OpenScope::Panel),
        (vec![OpenRow::NewChannel { name: "#ru".into() }], false)
    );
    tokio::time::advance(TYPING_PAUSE).await;
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn a_switcher_search_keeps_the_panels_channel_search_waiting() {
    let (runtime, _receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;
    advertise_mask_search(&runtime, &mut wire).await;

    _ = search(&runtime, "#rust", OpenScope::Panel);
    _ = search(&runtime, "#rust", OpenScope::Switcher);
    tokio::time::advance(TYPING_PAUSE).await;

    assert_eq!(wire.next_sent().await, "LIST *rust*");
}

fn join_channel(runtime: &Runtime, channel: &str) -> Vec<EngineToUi> {
    runtime.request(EngineRequestEnvelope {
        id: "join".into(),
        request: EngineRequest::JoinChannel {
            network_id: NetworkId(1),
            channel: channel.into(),
        },
    })
}

#[tokio::test]
async fn joining_a_channel_already_joined_only_focuses_it() {
    let (runtime, _receiver, mut wire, room) = joined_room_runtime_with(&[]).await;

    assert!(matches!(
        &join_channel(&runtime, "#ROOM")[..],
        [
            EngineToUi::FocusBufferRequested { command_id, buffer_id },
            EngineToUi::CommandResult { id },
        ] if command_id == "join" && *buffer_id == room && id == "join"
    ));
    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test]
async fn joining_a_listed_channel_joins_and_then_focuses_it() {
    let (runtime, mut receiver, mut wire, room) = joined_room_runtime_with(&[]).await;

    assert!(join_channel(&runtime, "#music").is_empty());
    assert_eq!(wire.next_sent().await, "JOIN #music");
    wire.server(":weblounge!u@host JOIN #music").await;
    wire.server(":offline.test 353 weblounge = #music :weblounge mel")
        .await;
    wire.server(":offline.test 366 weblounge #music :End of NAMES")
        .await;

    let focused = loop {
        match receiver.recv().await {
            Some(EngineToUi::FocusBufferRequested {
                command_id,
                buffer_id,
            }) if command_id == "join" => {
                break buffer_id;
            }
            Some(_) => {}
            None => panic!("engine output closed before the join landed"),
        }
    };
    assert_ne!(focused, room);
    assert!(
        rows(&runtime, "#music")
            .iter()
            .any(|row| matches!(row, OpenRow::Joined { buffer_id, .. } if *buffer_id == focused))
    );
}

#[tokio::test]
async fn joining_on_another_network_is_refused() {
    let (runtime, _receiver, _wire, _room) = joined_room_runtime_with(&[]).await;

    assert!(matches!(
        &runtime.request(EngineRequestEnvelope {
            id: "join".into(),
            request: EngineRequest::JoinChannel {
                network_id: NetworkId(9),
                channel: "#music".into(),
            },
        })[..],
        [EngineToUi::CommandRejected {
            message_key: EngineMessageKey::NetworkNotFound,
            ..
        }]
    ));
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn an_offline_panel_answers_from_local_state_and_asks_nothing() {
    let (runtime, _receiver, mut wire, _room) = joined_room_runtime_with(&["nico!n@host"]).await;
    set_harness_device_online(&runtime.state, false);

    assert_eq!(
        answer(&runtime, "nic", OpenScope::Panel),
        (vec![person("nico", None)], false)
    );
    assert_eq!(
        answer(&runtime, "carol", OpenScope::Panel),
        (Vec::new(), false)
    );
    tokio::time::advance(TYPING_PAUSE).await;

    expect_marker_next(&runtime, &mut wire).await;
}

#[tokio::test(flavor = "current_thread", start_paused = true)]
async fn a_check_whose_connection_was_replaced_still_tells_the_panel_to_search_again() {
    let (runtime, mut receiver, mut wire, _room) = joined_room_runtime_with(&[]).await;
    _ = search(&runtime, "carol", OpenScope::Switcher);
    lock(&runtime.state)
        .network
        .as_mut()
        .expect("network remains active")
        .instance += 1;

    tokio::time::advance(TYPING_PAUSE).await;

    sources_changed(&mut receiver).await;
    expect_marker_next(&runtime, &mut wire).await;
}

//! Real-server smoke coverage for the local Nix Ergo fixture.

use std::{env, time::Duration};

use weblounge_engine::{
    BufferKind, Engine, EngineRequest, EngineRequestEnvelope, EngineToUi, NetworkId, NotifyChange,
    NotifyLevel, NotifyRules, NotifySaveState, NotifySource, OpenRow, OpenScope, PeerPresence,
    SaslCredentials, UiToEngine,
};

#[tokio::test]
async fn connects_joins_and_confirms_a_message_against_ergo() {
    let Ok(endpoint) = env::var("WEBLOUNGE_ERGO_URL") else {
        return;
    };
    let (reader, mut reader_events) = connect_reader(&endpoint).await;
    let (engine, mut events, connected) =
        connect_engine(&endpoint, "engine-ergo", "Local Ergo", "#weblounge-test");
    assert!(connected.iter().any(|event| matches!(
        event,
        EngineToUi::NetworkStateChanged { network }
            if network.state == weblounge_engine::NetworkConnectionState::Connecting
    )));

    let buffer_id = tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.recv().await {
                Some(EngineToUi::BufferAdded { buffer })
                    if buffer.kind == BufferKind::Channel && buffer.title == "#weblounge-test" =>
                {
                    break buffer.id;
                }
                Some(_) => {}
                None => panic!("engine event stream closed before autojoin"),
            }
        }
    })
    .await
    .expect("Ergo autojoin completes");

    let text = concat!(
        "During the overnight deployment, operators watched every regional queue and ",
        "confirmed that each notification reached its intended recipient before continuing. "
    )
    .repeat(5);
    assert!(text.len() > 512);
    let optimistic = engine.handle(UiToEngine::Request(EngineRequestEnvelope {
        id: "send".into(),
        request: EngineRequest::SendMessage {
            buffer_id,
            text: text.clone(),
        },
    }));
    assert!(
        optimistic
            .iter()
            .any(|event| timeline_messages(event).any(|message| {
                message.text == text
                    && message.delivery == weblounge_engine::MessageDelivery::Optimistic
            }))
    );

    let received = receive_weblounge_message(&mut reader_events).await;
    assert_eq!(received.text, text);
    assert!(!received.text.contains('\n'));

    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.recv().await {
                Some(event) if timeline_messages(&event).any(|message| message.text == text) => {
                    let message = timeline_messages(&event)
                        .find(|message| message.text == text)
                        .expect("confirmed message is present");
                    assert_eq!(message.text, text);
                    assert_eq!(
                        message.delivery,
                        weblounge_engine::MessageDelivery::Confirmed
                    );
                    assert!(!message.server_ids.is_empty());
                    assert!(!message.text.contains('\n'));
                    break;
                }
                Some(_) => {}
                None => panic!("engine event stream closed before send confirmation"),
            }
        }
    })
    .await
    .expect("Ergo confirms the sent message");
    reader
        .quit()
        .reason("multiline regression complete")
        .await
        .expect("second client quits cleanly");
}

fn timeline_messages(
    event: &EngineToUi,
) -> impl Iterator<Item = &weblounge_engine::MessageProjection> {
    let upserted = match event {
        EngineToUi::TimelineChanged { upserted, .. } => upserted.as_slice(),
        _ => &[],
    };
    upserted.iter().filter_map(|item| match &item.body {
        weblounge_engine::timeline::ItemBody::Message(message) => Some(message),
        weblounge_engine::timeline::ItemBody::System(_)
        | weblounge_engine::timeline::ItemBody::Gap(_) => None,
    })
}

#[tokio::test]
async fn production_profile_pages_always_on_history_paths() {
    let Ok(endpoint) = env::var("WEBLOUNGE_ERGO_PRODUCTION_URL") else {
        return;
    };
    let (first, mut first_events) = connect_account(
        &endpoint,
        "weblounge",
        "weblounge",
        "weblounge-test",
        "#lounge",
    )
    .await;
    wait_for_own_join(&mut first_events, "weblounge", "#lounge").await;
    first
        .quit()
        .reason("always-on history setup")
        .await
        .expect("first device quits cleanly");

    let (bot, mut bot_events) = connect_account(
        &endpoint,
        "weblounge-bot",
        "weblounge-bot",
        "weblounge-bot-test",
        "#lounge",
    )
    .await;
    wait_for_own_join(&mut bot_events, "weblounge-bot", "#lounge").await;
    verify_mixed_history(&bot).await;
    verify_history_paging(&bot).await;
    bot.quit()
        .reason("history seeded")
        .await
        .expect("bot quits cleanly");

    let (fresh, mut fresh_events) = connect_account(
        &endpoint,
        "weblounge",
        "weblounge",
        "weblounge-test",
        "#lounge",
    )
    .await;
    wait_for_own_join(&mut fresh_events, "weblounge", "#lounge").await;
    fresh
        .quit()
        .reason("fresh profile verified")
        .await
        .expect("fresh device quits cleanly");
}

async fn verify_mixed_history(bot: &papo::Client) {
    let suffix = time_suffix();
    let first_text = format!("missed first {suffix}");
    let second_text = format!("missed second {suffix}");
    let multiline = format!("missed multiline {suffix} {}", "x".repeat(600));
    let notice_text = format!("missed notice {suffix}");
    for text in [&first_text, &second_text, &multiline] {
        bot.privmsg("#lounge", text)
            .await
            .expect("bot message is confirmed");
    }
    bot.notice("#lounge", &notice_text)
        .await
        .expect("bot notice is confirmed");
    tokio::time::sleep(Duration::from_secs(1)).await;

    let latest = bot
        .history("#lounge")
        .latest()
        .limit(3)
        .await
        .expect("latest history is available");
    let oldest = latest.cursor().expect("latest history has a paging cursor");
    let before = bot
        .history("#lounge")
        .before(oldest)
        .limit(100)
        .await
        .expect("older history is available");
    let messages = before
        .chat_messages()
        .chain(latest.chat_messages())
        .filter(|message| message.text.contains(&suffix))
        .collect::<Vec<_>>();
    assert_eq!(messages.len(), 3);
    assert_eq!(messages[0].text, first_text);
    assert_eq!(messages[1].text, second_text);
    assert_eq!(messages[2].text, multiline);
    assert!(messages.iter().all(|message| message.server_time.is_some()));
    assert!(latest.items.iter().any(|item| matches!(
        item,
        papo::Event::Notice(notice)
            if notice.text == notice_text && notice.server_time.is_some()
    )));
}

async fn verify_history_paging(bot: &papo::Client) {
    let paging_suffix = time_suffix();
    let expected = (0..1_025)
        .map(|index| format!("paging {paging_suffix} {index:04}"))
        .collect::<Vec<_>>();
    for text in &expected {
        bot.privmsg("#lounge", text)
            .await
            .expect("paging message is confirmed");
    }
    let mut page = bot
        .history("#lounge")
        .latest()
        .limit(100)
        .await
        .expect("latest paging history is available");
    let mut received = page
        .chat_messages()
        .filter(|message| message.text.contains(&paging_suffix))
        .map(|message| (message.text.clone(), message.msgid().cloned()))
        .collect::<Vec<_>>();
    loop {
        let oldest = page
            .cursor()
            .expect("a non-empty history page has a cursor");
        page = bot
            .history("#lounge")
            .before(oldest)
            .limit(100)
            .await
            .expect("older paging history is available");
        if page.items.is_empty() {
            break;
        }
        let older = page
            .chat_messages()
            .filter(|message| message.text.contains(&paging_suffix))
            .map(|message| (message.text.clone(), message.msgid().cloned()))
            .collect::<Vec<_>>();
        received.splice(0..0, older);
    }
    assert_eq!(
        received.iter().map(|(text, _)| text).collect::<Vec<_>>(),
        expected.iter().collect::<Vec<_>>()
    );
    assert_eq!(
        received
            .iter()
            .filter_map(|(_, msgid)| msgid.as_ref())
            .collect::<std::collections::HashSet<_>>()
            .len(),
        expected.len()
    );
}

fn time_suffix() -> String {
    papo::time::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("clock is after Unix epoch")
        .as_nanos()
        .to_string()
}

async fn connect_account(
    endpoint: &str,
    nickname: &str,
    account: &str,
    password: &str,
    channel: &str,
) -> (papo::Client, papo::Events) {
    papo::Client::builder(endpoint, nickname)
        .allow_insecure_auth(true)
        .sasl(papo::Sasl::plain(account, papo::Secret::new(password)))
        .autojoin([channel])
        .connect()
        .await
        .expect("papo client connects")
}

async fn wait_for_own_join(events: &mut papo::Events, nickname: &str, channel: &str) {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.next().await.map(|(event, _)| event) {
                Some(papo::Event::Joined(joined))
                    if joined.actor.nick() == nickname && joined.channel.name() == channel =>
                {
                    break;
                }
                Some(papo::Event::ChannelSynced(synced)) if synced.channel.name() == channel => {
                    break;
                }
                Some(papo::Event::Disconnected(disconnected)) => {
                    panic!("client disconnected before join: {disconnected}");
                }
                Some(_) => {}
                None => panic!("client stopped before join"),
            }
        }
    })
    .await
    .expect("client joins the channel");
}

async fn connect_reader(endpoint: &str) -> (papo::Client, papo::Events) {
    let (reader, mut events) = papo::Client::builder(endpoint, "weblounge-bot")
        .allow_insecure_auth(true)
        .sasl(papo::Sasl::plain(
            "weblounge-bot",
            papo::Secret::new("weblounge-bot-test"),
        ))
        .autojoin(["#weblounge-test"])
        .connect()
        .await
        .expect("second client connects to Ergo");
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.next().await.map(|(event, _)| event) {
                Some(papo::Event::Joined(joined))
                    if joined.actor.nick() == "weblounge-bot"
                        && joined.channel.name() == "#weblounge-test" =>
                {
                    break;
                }
                Some(papo::Event::Disconnected(disconnected)) => {
                    panic!("second client disconnected: {disconnected}");
                }
                Some(_) => {}
                None => panic!("second client stopped before autojoin"),
            }
        }
    })
    .await
    .expect("second client joins the test channel");
    (reader, events)
}

async fn receive_weblounge_message(events: &mut papo::Events) -> papo::event::Message {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.next().await.map(|(event, _)| event) {
                Some(papo::Event::Message(message)) if message.actor.nick() == "weblounge" => {
                    break message;
                }
                Some(papo::Event::Disconnected(disconnected)) => {
                    panic!("second client disconnected: {disconnected}");
                }
                Some(_) => {}
                None => panic!("second client stopped before receiving the message"),
            }
        }
    })
    .await
    .expect("second client receives the long message")
}

#[tokio::test]
async fn production_profile_keeps_notify_rules_on_the_server() {
    let Ok(endpoint) = env::var("WEBLOUNGE_ERGO_PRODUCTION_URL") else {
        return;
    };
    let (first, mut first_events, _) = connect_engine(
        &endpoint,
        "notify-first",
        "Production-profile Ergo",
        "#lounge",
    );
    let (network_id, loaded) = next_server_rules(&mut first_events, |_| true).await;
    let chosen = if loaded.level == Some(NotifyLevel::Mentions) {
        NotifyLevel::Nothing
    } else {
        NotifyLevel::Mentions
    };
    let immediate = first.handle(UiToEngine::Request(EngineRequestEnvelope {
        id: "notify-level".into(),
        request: EngineRequest::ChangeNotify {
            network_id,
            change: NotifyChange::NetworkLevel { level: chosen },
        },
    }));
    assert!(immediate.iter().any(|event| matches!(
        event,
        EngineToUi::CommandResult { id } if id == "notify-level"
    )));
    next_server_rules(&mut first_events, |rules| {
        rules.level == Some(chosen) && rules.save == NotifySaveState::Saved
    })
    .await;

    let (_second, mut second_events, _) = connect_engine(
        &endpoint,
        "notify-second",
        "Production-profile Ergo",
        "#lounge",
    );
    next_server_rules(&mut second_events, |rules| rules.level == Some(chosen)).await;
}

type EngineEvents = tokio::sync::mpsc::UnboundedReceiver<EngineToUi>;

/// Connects as the `weblounge` test account; also returns what the request answered at once.
fn connect_engine(
    endpoint: &str,
    instance: &str,
    label: &str,
    channel: &str,
) -> (Engine, EngineEvents, Vec<EngineToUi>) {
    let (engine, events) = Engine::with_events("integration", instance);
    let connecting = engine.handle(UiToEngine::Request(EngineRequestEnvelope {
        id: "connect".into(),
        request: EngineRequest::Connect {
            label: label.into(),
            endpoint: endpoint.into(),
            nickname: "weblounge".into(),
            sasl: SaslCredentials {
                account: "weblounge".into(),
                password: "weblounge-test".into(),
            },
            autojoin: vec![channel.into()],
            allow_insecure: true,
        },
    }));
    assert!(
        !connecting
            .iter()
            .any(|event| matches!(event, EngineToUi::CommandRejected { .. })),
        "the engine refused to connect: {connecting:?}"
    );
    (engine, events, connecting)
}

/// The next rules from the server that `wanted` accepts.
async fn next_server_rules(
    events: &mut EngineEvents,
    wanted: impl Fn(&NotifyRules) -> bool,
) -> (NetworkId, NotifyRules) {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.recv().await {
                Some(EngineToUi::NotifyRulesChanged { network_id, rules })
                    if rules.source == NotifySource::Server && wanted(&rules) =>
                {
                    break (network_id, rules);
                }
                Some(_) => {}
                None => panic!("engine event stream closed before the rules arrived"),
            }
        }
    })
    .await
    .expect("the server's rules arrive")
}

#[tokio::test]
async fn production_profile_open_panel_lists_channels_and_confirms_always_on_nicks() {
    let Ok(endpoint) = env::var("WEBLOUNGE_ERGO_PRODUCTION_URL") else {
        return;
    };
    let (bot, mut bot_events) = connect_account(
        &endpoint,
        "weblounge-bot",
        "weblounge-bot",
        "weblounge-bot-test",
        "#open-panel",
    )
    .await;
    wait_for_own_join(&mut bot_events, "weblounge-bot", "#open-panel").await;
    if bot
        .snapshot()
        .channel("#lounge")
        .is_ok_and(|joined| joined.is_some())
    {
        bot.part("#lounge")
            .await
            .expect("the bot leaves the shared channel");
    }
    bot.quit()
        .reason("always-on without a session")
        .await
        .expect("bot quits cleanly");

    let (engine, mut events, _) = connect_engine(
        &endpoint,
        "open-panel",
        "Production-profile Ergo",
        "#lounge",
    );
    let network_id = online_network(&mut events).await;

    let listed = settled_search(&engine, &mut events, network_id, "#open-pan").await;
    assert!(
        listed.iter().any(|row| matches!(
            row,
            OpenRow::Channel { name, users, .. } if name == "#open-panel" && *users >= 1
        )),
        "the list holds the bot's channel: {listed:?}"
    );

    let (unconfirmed, pending) = search_open(&engine, network_id, "weblounge-bot");
    assert!(unconfirmed.is_empty() && pending);
    assert_eq!(
        settled_search(&engine, &mut events, network_id, "weblounge-bot").await,
        [OpenRow::Person {
            nick: "weblounge-bot".into(),
            presence: Some(PeerPresence::Away),
            bot: false,
        }]
    );
    assert!(
        settled_search(&engine, &mut events, network_id, "nobody-has-this")
            .await
            .is_empty()
    );
}

/// Searches again after each lookup lands until nothing for `query` is pending.
async fn settled_search(
    engine: &Engine,
    events: &mut EngineEvents,
    network_id: NetworkId,
    query: &str,
) -> Vec<OpenRow> {
    loop {
        let (rows, pending) = search_open(engine, network_id, query);
        if !pending {
            return rows;
        }
        next_open_sources(events).await;
    }
}

/// The rows and pending flag the open panel answers for `query`.
fn search_open(engine: &Engine, network_id: NetworkId, query: &str) -> (Vec<OpenRow>, bool) {
    let answer = engine.handle(UiToEngine::Request(EngineRequestEnvelope {
        id: format!("open {query}"),
        request: EngineRequest::SearchOpen {
            network_id,
            query: query.into(),
            scope: OpenScope::Panel,
        },
    }));
    match answer.as_slice() {
        [
            EngineToUi::OpenResults { rows, pending, .. },
            EngineToUi::CommandResult { .. },
        ] => (rows.clone(), *pending),
        other => panic!("the panel search was not answered: {other:?}"),
    }
}

async fn online_network(events: &mut EngineEvents) -> NetworkId {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.recv().await {
                Some(EngineToUi::NetworkStateChanged { network })
                    if network.state == weblounge_engine::NetworkConnectionState::Online =>
                {
                    break network.id;
                }
                Some(_) => {}
                None => panic!("engine event stream closed before going online"),
            }
        }
    })
    .await
    .expect("the engine goes online")
}

async fn next_open_sources(events: &mut EngineEvents) {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            match events.recv().await {
                Some(EngineToUi::OpenSourcesChanged { .. }) => break,
                Some(_) => {}
                None => panic!("engine event stream closed before the lookup landed"),
            }
        }
    })
    .await
    .expect("the open panel's lookup lands");
}

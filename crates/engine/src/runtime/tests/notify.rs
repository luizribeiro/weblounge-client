use weblounge_notify_rules::KeyWrite;

mod commands;

use super::{Runtime, attach_shell, harness, lock, process_event, register_connection, wire};
use crate::test_events::NextEvent;
use crate::{
    BufferId, EngineMessageKey, EngineRequest, EngineRequestEnvelope, EngineToUi, NetworkId,
    NotifyChange, NotifyConversation, NotifyLevel, NotifyRules, NotifySaveState, NotifySource,
    notify,
};

const METADATA_CAPS: &[&str] = &["batch", "draft/metadata-2", "labeled-response"];
const NOTIFY_TOKEN: &str = " weblounge.org/NOTIFY=1,a";
const KEY_REPLY: &str = "761 weblounge weblounge weblounge.org/notify private";

struct Session {
    client: papo::Client,
    events: papo::Events,
    wire: papo_testing::Wire,
    receiver: tokio::sync::mpsc::UnboundedReceiver<EngineToUi>,
    runtime: Runtime,
}

impl Session {
    fn new() -> Self {
        let (client, events, wire) = wire(papo::Client::builder("irc://offline.test", "weblounge"));
        let (state, outbound, receiver) = harness(client.clone());
        Self {
            client,
            events,
            wire,
            receiver,
            runtime: Runtime { state, outbound },
        }
    }

    async fn connect(&mut self, isupport: &str) {
        register_connection(&mut self.wire, METADATA_CAPS, isupport, false).await;
        self.process_until(|event| matches!(event, papo::Event::Connected(_)))
            .await;
    }

    async fn process_until(&mut self, done: impl Fn(&papo::Event) -> bool) {
        loop {
            let event = self
                .events
                .next_event()
                .await
                .expect("papo events stay open");
            let finished = done(&event);
            let Runtime { state, outbound } = &self.runtime;
            process_event(state, outbound, &self.client, 1, event);
            if finished {
                return;
            }
        }
    }

    async fn join(&mut self, channel: &str) -> BufferId {
        self.wire
            .server(format!(":weblounge!u@host JOIN {channel}"))
            .await;
        self.process_until(|event| matches!(event, papo::Event::Joined(_)))
            .await;
        let channel = self
            .client
            .snapshot()
            .name_rules()
            .expect("name rules")
            .channel(channel);
        lock(&self.runtime.state)
            .network
            .as_ref()
            .and_then(|running| running.model.buffer_id_for_channel(&channel))
            .expect("joined channel has a buffer")
    }

    /// The next rules the engine sends to every attached UI.
    async fn rules(&mut self) -> NotifyRules {
        loop {
            if let EngineToUi::NotifyRulesChanged { rules, .. } = self
                .receiver
                .recv()
                .await
                .expect("engine output stays open")
            {
                return rules;
            }
        }
    }

    async fn rules_until(&mut self, wanted: impl Fn(&NotifyRules) -> bool) -> NotifyRules {
        loop {
            let rules = self.rules().await;
            if wanted(&rules) {
                return rules;
            }
        }
    }

    async fn rules_saved(&mut self) -> NotifyRules {
        self.rules_until(|rules| rules.save == NotifySaveState::Saved)
            .await
    }

    /// The next line the client sends that contains `needle`, past other requests.
    async fn sent(&mut self, needle: &str) -> String {
        loop {
            let line = self.wire.next_sent().await;
            if line.contains(needle) {
                return line;
            }
        }
    }

    async fn answer(&mut self, request: &str, reply: &str) {
        let label = request
            .strip_prefix("@label=")
            .and_then(|line| line.split_once(' '))
            .map(|(label, _)| label)
            .expect("metadata requests are labeled");
        self.wire
            .server(format!("@label={label} :offline.test {reply}"))
            .await;
    }

    /// Connects to a server that keeps the rules, which hold `stored`.
    async fn connect_with_server_rules(&mut self, stored: &str) {
        self.connect_answering_read(&format!("{KEY_REPLY} :{stored}"))
            .await;
    }

    async fn connect_answering_read(&mut self, reply: &str) {
        self.connect(NOTIFY_TOKEN).await;
        let subscribe = self.sent("METADATA * SUB weblounge.org/notify").await;
        self.answer(&subscribe, "770 weblounge weblounge.org/notify")
            .await;
        let get = self.sent("GET weblounge.org/notify").await;
        assert!(get.ends_with(" METADATA weblounge GET weblounge.org/notify"));
        self.answer(&get, reply).await;
    }

    fn change(&self, change: NotifyChange) -> Vec<EngineToUi> {
        self.runtime.request(EngineRequestEnvelope {
            id: "notify".into(),
            request: EngineRequest::ChangeNotify {
                network_id: NetworkId(1),
                change,
            },
        })
    }

    async fn device_rules(&self) -> String {
        let storage = lock(&self.runtime.state).storage.clone();
        notify::device::load(storage.as_ref(), "Test")
            .await
            .expect("device settings readable")
    }

    async fn seed_device_rules(&self, value: &str) {
        let storage = lock(&self.runtime.state).storage.clone();
        notify::device::store(storage.as_ref(), "Test", &KeyWrite::Set(value.into()))
            .await
            .expect("device settings writable");
    }
}

fn rejection(output: &[EngineToUi]) -> Option<EngineMessageKey> {
    match output {
        [EngineToUi::CommandRejected { message_key, .. }] => Some(*message_key),
        _ => None,
    }
}

fn channel(name: &str) -> NotifyConversation {
    NotifyConversation::Channel { name: name.into() }
}

fn direct(nick: &str) -> NotifyConversation {
    NotifyConversation::Direct { nick: nick.into() }
}

#[tokio::test]
async fn without_the_token_rules_load_from_the_device_for_every_ui() {
    let mut session = Session::new();
    session.seed_device_rules("1 l=n q=#random").await;
    session.connect("").await;
    let loaded = session.rules().await;
    let random = session.join("#random").await;

    let attached = attach_shell(
        lock(&session.runtime.state)
            .network
            .as_mut()
            .expect("network runs"),
        "attach".into(),
    );

    assert_eq!(
        (loaded.source, loaded.default, loaded.level),
        (
            NotifySource::Device,
            NotifyLevel::Mentions,
            Some(NotifyLevel::Nothing)
        )
    );
    assert!(attached.iter().any(|event| matches!(
        event,
        EngineToUi::BuffersChanged { buffers, .. } if buffers.iter().any(|buffer| {
            buffer.id == random && buffer.notify.as_ref().is_some_and(|notify| notify.muted)
        })
    )));
    assert!(attached.iter().any(
        |event| matches!(event, EngineToUi::NotifyRulesChanged { rules, .. } if *rules == loaded)
    ));
}

#[tokio::test]
async fn a_newer_format_on_the_device_is_shown_and_never_overwritten() {
    let mut session = Session::new();
    session.seed_device_rules("2 l=a").await;
    session.connect("").await;

    assert_eq!(session.rules().await.save, NotifySaveState::NewerFormat);
    assert_eq!(
        rejection(&session.change(NotifyChange::NetworkLevel {
            level: NotifyLevel::Every
        })),
        Some(EngineMessageKey::NotifyRulesNewerFormat)
    );
    assert_eq!(session.device_rules().await, "2 l=a");
}

#[tokio::test]
async fn a_change_shows_at_once_and_is_saved_on_the_device() {
    let mut session = Session::new();
    session.seed_device_rules("1 l=n").await;
    session.connect("").await;
    session.rules().await;
    let random = session.join("#random").await;
    let output = session.change(NotifyChange::Mute {
        conversation: channel("#random"),
        muted: true,
    });

    assert!(output.iter().any(|event| matches!(
        event,
        EngineToUi::BufferUpdated { buffer } if buffer.id == random
            && buffer.notify.as_ref().is_some_and(|notify| notify.muted)
    )));
    assert!(matches!(
        output.last(),
        Some(EngineToUi::CommandResult { .. })
    ));
    assert_eq!(session.rules_saved().await.exceptions.len(), 1);
    assert_eq!(session.device_rules().await, "1 l=n q=#random");
}

#[tokio::test]
async fn a_conversation_that_is_not_open_here_is_changed_by_its_name() {
    let mut session = Session::new();
    session.seed_device_rules("1 l=n").await;
    session.connect("").await;
    session.rules().await;

    session.change(NotifyChange::Mute {
        conversation: direct("bender"),
        muted: true,
    });
    session.change(NotifyChange::ConversationLevel {
        conversation: channel("#elsewhere"),
        level: Some(NotifyLevel::Mentions),
    });
    session.rules_saved().await;
    assert_eq!(session.device_rules().await, "1 l=n m=#elsewhere q=bender");

    session.change(NotifyChange::Mute {
        conversation: direct("bender"),
        muted: false,
    });
    session.rules_saved().await;
    assert_eq!(session.device_rules().await, "1 l=n m=#elsewhere");
}

#[tokio::test]
async fn changes_the_rules_cannot_hold_are_refused_with_a_typed_error() {
    let channels: Vec<String> = (0..27).map(|n| format!("#channel-{n:02}")).collect();
    let mut session = Session::new();
    session
        .seed_device_rules(&format!("1 q={}", channels.join(",")))
        .await;
    session.connect("").await;
    session.rules().await;
    session.join("#random").await;

    for (change, refusal) in [
        (
            NotifyChange::Mute {
                conversation: channel("#random"),
                muted: true,
            },
            EngineMessageKey::NotifyRulesFull,
        ),
        (
            NotifyChange::ConversationLevel {
                conversation: direct("alice"),
                level: Some(NotifyLevel::Every),
            },
            EngineMessageKey::NotifyDirectLevel,
        ),
        (
            NotifyChange::Mute {
                conversation: channel("#a b"),
                muted: true,
            },
            EngineMessageKey::NotifyConversationRequired,
        ),
    ] {
        assert_eq!(rejection(&session.change(change)), Some(refusal));
    }
    assert_eq!(
        session.device_rules().await,
        format!("1 q={}", channels.join(","))
    );
}

#[tokio::test]
async fn with_the_token_rules_live_in_the_server_key_and_follow_other_sessions() {
    let mut session = Session::new();
    session.connect_with_server_rules("1 l=m q=#random").await;
    let loaded = session.rules().await;
    session.join("#ops").await;

    session.change(NotifyChange::Mute {
        conversation: channel("#ops"),
        muted: true,
    });
    let first = session.sent("METADATA * SET").await;
    session.change(NotifyChange::NetworkLevel {
        level: NotifyLevel::Nothing,
    });
    session
        .answer(&first, &format!("{KEY_REPLY} :1 l=m q=#ops,#random"))
        .await;
    let second = session.sent("METADATA * SET").await;
    session
        .answer(&second, &format!("{KEY_REPLY} :1 l=n q=#ops,#random"))
        .await;
    let saved = session
        .rules_until(|rules| {
            rules.save == NotifySaveState::Saved && rules.level == Some(NotifyLevel::Nothing)
        })
        .await;
    session
        .wire
        .server(":offline.test METADATA weblounge weblounge.org/notify private :1 l=a")
        .await;
    session
        .process_until(|event| {
            matches!(event, papo::Event::MetadataChanged(changed)
                if changed.value.as_ref().is_some_and(|value| value.value == "1 l=a"))
        })
        .await;
    let elsewhere = session
        .rules_until(|rules| rules.level == Some(NotifyLevel::Every))
        .await;

    assert_eq!(
        (loaded.source, loaded.default, loaded.level),
        (
            NotifySource::Server,
            NotifyLevel::Every,
            Some(NotifyLevel::Mentions)
        )
    );
    assert!(first.ends_with(" METADATA * SET weblounge.org/notify :1 l=m q=#ops,#random"));
    assert!(second.ends_with(" METADATA * SET weblounge.org/notify :1 l=n q=#ops,#random"));
    assert_eq!(saved.exceptions.len(), 2);
    assert!(elsewhere.exceptions.is_empty());
    assert_eq!(session.device_rules().await, "");
}

#[tokio::test]
async fn a_rate_limited_write_stays_shown_and_is_retried_after_a_backoff() {
    let mut session = Session::new();
    session.connect_with_server_rules("1 l=a").await;
    session.rules().await;
    session.join("#ops").await;
    session.change(NotifyChange::Mute {
        conversation: channel("#ops"),
        muted: true,
    });
    let throttled = session.sent("METADATA * SET").await;

    tokio::time::pause();
    session
        .answer(
            &throttled,
            "FAIL METADATA RATE_LIMITED weblounge weblounge.org/notify 12 :Please wait",
        )
        .await;
    let waiting = session
        .rules_until(|rules| rules.save == NotifySaveState::Saving)
        .await;
    let retried = session.sent("METADATA * SET").await;
    session
        .answer(&retried, &format!("{KEY_REPLY} :1 l=a q=#ops"))
        .await;
    let saved = session.rules_saved().await;

    assert_eq!(waiting.exceptions.len(), 1);
    assert!(retried.ends_with(" METADATA * SET weblounge.org/notify :1 l=a q=#ops"));
    assert_eq!(saved.exceptions, waiting.exceptions);
}

#[tokio::test]
async fn a_key_the_server_shows_to_everyone_is_removed_and_the_device_keeps_the_rules() {
    let mut session = Session::new();
    session.seed_device_rules("1 l=n").await;
    session
        .connect_answering_read("761 weblounge weblounge weblounge.org/notify * :1 l=a q=#secret")
        .await;
    let removal = session.sent("METADATA * SET").await;
    session
        .answer(
            &removal,
            "766 weblounge weblounge weblounge.org/notify :Key deleted",
        )
        .await;
    let rules = session.rules().await;

    assert!(removal.ends_with(" METADATA * SET weblounge.org/notify"));
    assert_eq!(
        (rules.source, rules.level),
        (NotifySource::Device, Some(NotifyLevel::Nothing))
    );
}

#[tokio::test]
async fn a_key_another_session_makes_public_is_removed_until_the_server_accepts() {
    let mut session = Session::new();
    session.connect_with_server_rules("1 l=m").await;
    session.rules().await;
    session.seed_device_rules("1 l=n").await;
    session
        .wire
        .server(":offline.test METADATA weblounge weblounge.org/notify * :1 l=a")
        .await;
    session
        .process_until(|event| {
            matches!(event, papo::Event::MetadataChanged(changed)
                if changed.value.as_ref().is_some_and(|value| value.value == "1 l=a"))
        })
        .await;
    let throttled = session.sent("METADATA * SET").await;

    tokio::time::pause();
    session
        .answer(
            &throttled,
            "FAIL METADATA RATE_LIMITED weblounge weblounge.org/notify 12 :Please wait",
        )
        .await;
    let rules = session
        .rules_until(|rules| rules.source == NotifySource::Device)
        .await;
    let retried = session.sent("METADATA * SET").await;

    assert!(retried.ends_with(" METADATA * SET weblounge.org/notify"));
    assert_eq!(rules.level, Some(NotifyLevel::Nothing));
}

#[tokio::test]
async fn leaving_a_channel_ends_its_exception_and_a_dm_keeps_its_own() {
    let mut session = Session::new();
    session
        .connect_with_server_rules("1 q=#random,bender")
        .await;
    session.rules().await;
    session.join("#random").await;
    session.wire.server(":alice!a@host JOIN #random").await;
    session.wire.server(":alice!a@host PART #random").await;
    session.wire.server(":weblounge!u@host PART #random").await;
    session
        .process_until(|event| {
            matches!(event, papo::Event::Parted(parted) if parted.actor_party == papo::Party::Me)
        })
        .await;

    let write = session.sent("METADATA * SET").await;

    assert!(write.ends_with(" METADATA * SET weblounge.org/notify :1 q=bender"));
}

#[tokio::test]
async fn a_failed_first_read_is_retried_after_a_backoff() {
    let mut session = Session::new();
    session.connect(NOTIFY_TOKEN).await;
    let subscribe = session.sent("METADATA * SUB weblounge.org/notify").await;
    session
        .answer(&subscribe, "770 weblounge weblounge.org/notify")
        .await;
    let get = session.sent("GET weblounge.org/notify").await;

    tokio::time::pause();
    session
        .answer(
            &get,
            "FAIL METADATA INTERNAL_ERROR weblounge :Try again later",
        )
        .await;
    let subscribe = session.sent("METADATA * SUB weblounge.org/notify").await;
    session
        .answer(&subscribe, "770 weblounge weblounge.org/notify")
        .await;
    let get = session.sent("GET weblounge.org/notify").await;
    session.answer(&get, &format!("{KEY_REPLY} :1 l=n")).await;
    let rules = session.rules().await;

    assert_eq!(
        (rules.source, rules.level),
        (NotifySource::Server, Some(NotifyLevel::Nothing))
    );
}

const KEY_ABSENT: &str = "766 weblounge weblounge weblounge.org/notify :Key not set";

#[tokio::test]
async fn rules_kept_on_the_device_move_to_a_server_that_has_none() {
    let mut session = Session::new();
    session.seed_device_rules("1 l=n q=#random").await;
    session.connect_answering_read(KEY_ABSENT).await;

    let upload = session.sent("METADATA * SET").await;
    session
        .answer(&upload, &format!("{KEY_REPLY} :1 l=n q=#random"))
        .await;
    let saved = session
        .rules_until(|rules| rules.save == NotifySaveState::Saved && !rules.exceptions.is_empty())
        .await;

    assert!(upload.ends_with(" METADATA * SET weblounge.org/notify :1 l=n q=#random"));
    assert_eq!(
        (saved.source, saved.level, saved.exceptions.len()),
        (NotifySource::Server, Some(NotifyLevel::Nothing), 1)
    );
    assert_eq!(session.device_rules().await, "");
}

#[tokio::test]
async fn rules_the_server_already_keeps_win_over_the_device_copy() {
    let mut session = Session::new();
    session.seed_device_rules("1 q=#random").await;
    session.connect_with_server_rules("1 l=a").await;

    let rules = session.rules().await;

    assert_eq!(
        (rules.source, rules.level, rules.exceptions.len()),
        (NotifySource::Server, Some(NotifyLevel::Every), 0)
    );
    assert_eq!(session.device_rules().await, "");
}

#[tokio::test]
async fn a_refused_upload_keeps_the_device_copy_for_the_next_connection() {
    let mut session = Session::new();
    session.seed_device_rules("1 q=#random").await;
    session.connect_answering_read(KEY_ABSENT).await;

    let upload = session.sent("METADATA * SET").await;
    session
        .answer(
            &upload,
            "FAIL METADATA KEY_NO_PERMISSION weblounge weblounge.org/notify :Not allowed",
        )
        .await;
    let refused = session
        .rules_until(|rules| matches!(rules.save, NotifySaveState::Failed { .. }))
        .await;

    assert!(refused.exceptions.is_empty());
    assert_eq!(session.device_rules().await, "1 q=#random");
}

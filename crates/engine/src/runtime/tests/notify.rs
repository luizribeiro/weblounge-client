use weblounge_notify_rules::KeyWrite;

use super::{Runtime, attach_shell, harness, lock, process_event, register_connection, wire};
use crate::test_events::NextEvent;
use crate::{
    BufferId, EngineToUi, NotifyLevel, NotifyRules, NotifySaveState, NotifySource, notify,
};

const METADATA_CAPS: &[&str] = &["batch", "draft/metadata-2", "labeled-response"];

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

    async fn seed_device_rules(&self, value: &str) {
        let storage = lock(&self.runtime.state).storage.clone();
        notify::device::store(storage.as_ref(), "Test", &KeyWrite::Set(value.into()))
            .await
            .expect("device settings writable");
    }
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
            buffer.id == random && buffer.notify.is_some_and(|notify| notify.muted)
        })
    )));
    assert!(attached.iter().any(
        |event| matches!(event, EngineToUi::NotifyRulesChanged { rules, .. } if *rules == loaded)
    ));
}

#[tokio::test]
async fn a_newer_format_on_the_device_is_shown_as_such() {
    let mut session = Session::new();
    session.seed_device_rules("2 l=a").await;
    session.connect("").await;

    assert_eq!(session.rules().await.save, NotifySaveState::NewerFormat);
}

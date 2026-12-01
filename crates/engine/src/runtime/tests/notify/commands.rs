use super::{Session, rejection};
use crate::{
    BufferId, EngineMessageKey, EngineRequest, EngineRequestEnvelope, EngineToUi, runtime::lock,
};

impl Session {
    fn submit(&self, buffer_id: BufferId, input: &str) -> Vec<EngineToUi> {
        self.runtime.request(EngineRequestEnvelope {
            id: "command".into(),
            request: EngineRequest::SubmitInput {
                buffer_id,
                input: input.into(),
                reply_to: None,
            },
        })
    }

    fn server_buffer(&self) -> BufferId {
        lock(&self.runtime.state)
            .network
            .as_ref()
            .expect("network runs")
            .model
            .server_buffer_id()
    }

    async fn direct_message_from(&mut self, nick: &str) {
        self.wire
            .server(format!(":{nick}!u@host PRIVMSG weblounge :hello"))
            .await;
        self.process_until(|event| matches!(event, papo::Event::Message(_)))
            .await;
    }

    /// Connects with device-kept rules holding `stored` and waits until they load.
    async fn connect_with_device_rules(&mut self, stored: &str) {
        self.seed_device_rules(stored).await;
        self.connect("").await;
        self.rules().await;
    }
}

fn muted(output: &[EngineToUi], buffer_id: BufferId) -> Option<bool> {
    output.iter().find_map(|event| match event {
        EngineToUi::BufferUpdated { buffer } if buffer.id == buffer_id => {
            buffer.notify.as_ref().map(|notify| notify.muted)
        }
        _ => None,
    })
}

#[tokio::test]
async fn mute_and_unmute_the_conversation_typed_in_or_named() {
    let mut session = Session::new();
    session.connect_with_device_rules("1 l=a").await;
    let random = session.join("#random").await;
    session.direct_message_from("bender").await;

    assert_eq!(muted(&session.submit(random, "/mute"), random), Some(true));
    assert_eq!(session.rules_saved().await.exceptions.len(), 1);
    assert_eq!(session.device_rules().await, "1 l=a q=#random");

    let server = session.server_buffer();
    session.submit(server, "/mute Bender");
    assert_eq!(session.rules_saved().await.exceptions.len(), 2);
    assert_eq!(session.device_rules().await, "1 l=a q=#random,bender");

    assert_eq!(
        muted(&session.submit(server, "/unmute #RANDOM"), random),
        Some(false)
    );
    assert_eq!(session.rules_saved().await.exceptions.len(), 1);
    assert_eq!(session.device_rules().await, "1 l=a q=bender");
}

#[tokio::test]
async fn notify_sets_a_channel_level_and_default_follows_the_network_again() {
    let mut session = Session::new();
    session.connect_with_device_rules("").await;
    let ops = session.join("#ops").await;
    let server = session.server_buffer();

    session.submit(ops, "/notify every");
    assert_eq!(session.rules_saved().await.exceptions.len(), 1);
    assert_eq!(session.device_rules().await, "1 a=#ops");

    session.submit(server, "/notify nothing #ops");
    session.rules_saved().await;
    assert_eq!(session.device_rules().await, "1 n=#ops");

    session.submit(ops, "/notify default");
    assert!(session.rules_saved().await.exceptions.is_empty());
    assert_eq!(session.device_rules().await, "");
}

#[tokio::test]
async fn notify_refuses_a_level_for_a_direct_message_or_an_unknown_word() {
    let mut session = Session::new();
    session.connect_with_device_rules("").await;
    let ops = session.join("#ops").await;
    session.direct_message_from("bender").await;

    assert_eq!(
        rejection(&session.submit(ops, "/notify every bender")),
        Some(EngineMessageKey::NotifyDirectLevel)
    );
    assert_eq!(
        rejection(&session.submit(ops, "/notify loud")),
        Some(EngineMessageKey::NotifyLevelUnknown)
    );
}

#[tokio::test]
async fn mute_refuses_what_is_not_an_open_conversation() {
    let mut session = Session::new();
    session.connect_with_device_rules("").await;
    let server = session.server_buffer();

    assert_eq!(
        rejection(&session.submit(server, "/mute")),
        Some(EngineMessageKey::NotifyConversationRequired)
    );
    assert_eq!(
        rejection(&session.submit(server, "/unmute #nowhere")),
        Some(EngineMessageKey::NotifyConversationNotOpen)
    );
}

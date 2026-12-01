//! Platform-neutral weblounge engine composition.

mod away_check;
mod backoff;
mod ban_mask;
mod chat_list_snapshot;
/// Runtime slash-command metadata and registration.
pub mod commands;
mod direct_peer;
mod fetched_parents;
mod filehost;
mod members;
mod mode_string;
mod name_key;
mod notification_settings;
mod notify;
mod open_lookups;
mod open_panel;
mod paused_lookups;
mod peer_pin;
mod protocol;
mod public_suffix;
mod push_device;
mod pushed_messages;
mod reactions;
pub mod read_model;
mod redaction;
mod reply_quote;
mod request_error;
mod runtime;
mod saved_message;
mod services;
mod settings;
mod state;
pub mod storage;
pub mod timeline;
mod typing;
mod upload_approvals;
mod upload_policy;
mod upload_target;
mod witnessed_presence;

#[cfg(all(target_arch = "wasm32", target_os = "unknown"))]
use std::sync::Arc;

use tokio::sync::mpsc;

#[cfg(all(target_arch = "wasm32", target_os = "unknown"))]
use std::rc::Rc;

pub use notify::{
    ConversationNotify, NotifyChange, NotifyConversation, NotifyException, NotifyLevel,
    NotifyOutcome, NotifyRules, NotifySaveState, NotifySource,
};
pub use settings::{AppSetting, AppSettings, Density, SettingChange, Settings, ThemePreference};

pub use protocol::{
    AccountProjection, BufferId, BufferKind, BufferProjection, BufferSyncState, ChannelStatus,
    ClientDeploymentConfig, CompletionCandidate, CompletionTrigger, ConnectionFailureReason,
    DeploymentConfig, DirectIdentityState, EngineMessageKey, EngineRequest, EngineRequestEnvelope,
    EngineToUi, Hello, HistoryDirection, HostedNetworkConfig, HostedOAuthConfig, LocalSendId,
    MemberGroup, MemberProjection, MembershipKind, MembershipProjection, MessageAuthorship,
    MessageDelivery, MessageId, MessageKind, MessageProjection, NetworkConnectionState, NetworkId,
    NetworkProjection, NoticeAction, NoticeKind, NoticeSource, NoticeTone, OfflineReason, OpenRow,
    OpenScope, OwnChangeDelivery, PeerPresence, PushDeploymentConfig, PushDeviceCredentials,
    PushFailure, PushRoute, PushState, PushUnsupportedReason, ReactionActorProjection,
    ReactionProjection, RedactedSecret, Redaction, ReleaseChannel, ReplyParent, SaslCredentials,
    ShellKind, TypingProjection, UiToEngine, UnverifiedSender, UploadApproval, UploadAuthorization,
    UploadResolution,
};

/// Reads service-worker push records while constructing the web engine.
#[doc(hidden)]
pub async fn load_pushed_messages<B: storage::KvBackend>(
    storage: &B,
) -> Result<Vec<pushed_messages::PushedMessage>, storage::StorageError> {
    pushed_messages::read(storage).await
}

/// The product engine owned by a platform host.
pub struct Engine {
    build_id: String,
    instance_id: String,
    runtime: runtime::Runtime,
}

impl Engine {
    /// Creates an engine for one application build and host lifetime.
    #[must_use]
    pub fn new(build_id: impl Into<String>, instance_id: impl Into<String>) -> Self {
        let (outbound, _events) = mpsc::unbounded_channel();
        Self::with_sender(build_id, instance_id, outbound)
    }

    /// Creates an engine and a receiver for asynchronous protocol events.
    pub fn with_events(
        build_id: impl Into<String>,
        instance_id: impl Into<String>,
    ) -> (Self, mpsc::UnboundedReceiver<EngineToUi>) {
        let (outbound, events) = mpsc::unbounded_channel();
        (Self::with_sender(build_id, instance_id, outbound), events)
    }

    /// Creates a web engine with its worker-owned persistent backend and preloaded cache record.
    #[cfg(all(target_arch = "wasm32", target_os = "unknown"))]
    pub fn with_events_and_storage(
        build_id: impl Into<String>,
        instance_id: impl Into<String>,
        build_version: impl Into<String>,
        storage: Rc<storage::WebKv>,
        cached_snapshot: Option<Vec<u8>>,
        cached_pushed_messages: Vec<pushed_messages::PushedMessage>,
        calendar: Arc<dyn timeline::LocalCalendar>,
    ) -> (Self, mpsc::UnboundedReceiver<EngineToUi>) {
        let (outbound, events) = mpsc::unbounded_channel();
        (
            Self {
                build_id: build_id.into(),
                instance_id: instance_id.into(),
                runtime: runtime::Runtime::with_storage(
                    outbound,
                    storage,
                    cached_snapshot,
                    cached_pushed_messages,
                    build_version.into(),
                    calendar,
                ),
            },
            events,
        )
    }

    fn with_sender(
        build_id: impl Into<String>,
        instance_id: impl Into<String>,
        outbound: mpsc::UnboundedSender<EngineToUi>,
    ) -> Self {
        Self {
            build_id: build_id.into(),
            instance_id: instance_id.into(),
            runtime: runtime::Runtime::new(outbound),
        }
    }

    /// Handles one typed UI message and returns ordered engine events.
    #[must_use]
    pub fn handle(&self, message: UiToEngine) -> Vec<EngineToUi> {
        match message {
            UiToEngine::Hello(hello) => self.hello(hello),
            UiToEngine::Request(envelope) => self.runtime.request(envelope),
        }
    }

    fn hello(&self, hello: Hello) -> Vec<EngineToUi> {
        if hello.build_id == self.build_id {
            vec![
                EngineToUi::Ready {
                    engine_instance: self.instance_id.clone(),
                    revision: 0,
                },
                EngineToUi::CommandSpecsChanged {
                    specs: commands::registry().specs().to_vec(),
                },
            ]
        } else {
            vec![EngineToUi::IncompatibleBuild {
                engine: self.build_id.clone(),
                ui: hello.build_id,
            }]
        }
    }
}

/// Creates a papo client builder for a weblounge connection.
pub fn client_builder(endpoint: &str, nickname: &str) -> papo::Builder {
    papo::Client::builder(endpoint, nickname).enable(papo::Feature::WebPush)
}

#[cfg(test)]
mod test_events {
    /// papo pairs each event with the state right after it; these tests only read the event.
    pub(crate) trait NextEvent {
        async fn next_event(&mut self) -> Option<papo::Event>;
    }

    impl NextEvent for papo::Events {
        async fn next_event(&mut self) -> Option<papo::Event> {
            self.next().await.map(|(event, _)| event)
        }
    }
}

#[cfg(test)]
mod tests {
    use papo_testing::wire;

    use crate::test_events::NextEvent;
    use crate::{
        Engine, EngineMessageKey, EngineRequest, EngineRequestEnvelope, EngineToUi, Hello,
        ShellKind, UiToEngine,
    };

    #[tokio::test]
    async fn client_builder_registers_with_papo() {
        let (_client, mut events, mut wire) =
            wire(super::client_builder("irc://offline.test", "weblounge"));

        wire.register(&[]).await;

        loop {
            match events.next_event().await {
                Some(papo::Event::Connected(connected)) => {
                    assert_eq!(connected.welcome, "Welcome to the ErgoTest IRC Network");
                    break;
                }
                Some(_) => {}
                None => panic!("papo stopped before registration completed"),
            }
        }
    }

    #[test]
    fn handshake_rejects_a_stale_ui_build() {
        let engine = Engine::new("current", "engine-1");

        assert_eq!(
            engine.handle(UiToEngine::Hello(Hello {
                build_id: "stale".into(),
                client_id: "tab-1".into(),
                last_revision: None,
                shell: ShellKind::Web,
            })),
            [EngineToUi::IncompatibleBuild {
                engine: "current".into(),
                ui: "stale".into(),
            }]
        );
    }

    #[test]
    fn handshake_delivers_the_runtime_command_registry() {
        let engine = Engine::new("current", "engine-1");
        let output = engine.handle(UiToEngine::Hello(Hello {
            build_id: "current".into(),
            client_id: "tab-1".into(),
            last_revision: None,
            shell: ShellKind::Web,
        }));

        assert!(matches!(
            output.as_slice(),
            [EngineToUi::Ready { .. }, EngineToUi::CommandSpecsChanged { specs }]
                if specs.iter().any(|spec| spec.name == "help")
        ));
    }

    #[test]
    fn diagnostic_command_emits_an_event_then_a_result() {
        let engine = Engine::new("build", "engine-1");

        assert_eq!(
            engine.handle(UiToEngine::Request(EngineRequestEnvelope {
                id: "command-1".into(),
                request: EngineRequest::Diagnostic {
                    message: "worker alive".into(),
                },
            })),
            [
                EngineToUi::Diagnostic {
                    command_id: "command-1".into(),
                    message: "worker alive".into(),
                },
                EngineToUi::CommandResult {
                    id: "command-1".into(),
                },
            ]
        );
    }

    #[test]
    fn submit_input_surfaces_typed_parse_errors() {
        let engine = Engine::new("build", "engine-1");
        assert_eq!(
            engine.handle(UiToEngine::Request(EngineRequestEnvelope {
                id: "bad-command".into(),
                request: EngineRequest::SubmitInput {
                    buffer_id: crate::BufferId(1),
                    input: "/whois mel".into(),
                    reply_to: None,
                },
            })),
            [EngineToUi::CommandRejected {
                id: "bad-command".into(),
                message_key: EngineMessageKey::ComposerUnknownCommand,
                values: None,
            }]
        );
    }
}

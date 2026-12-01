use serde::{Deserialize, Serialize};
use ts_rs::TS;
use weblounge_notify_rules::{Level, Outcome};

use crate::{EngineMessageKey, name_key::NameKey};

/// How much a network or a conversation notifies.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum NotifyLevel {
    /// Every message.
    Every,
    /// Mentions; at network level, direct messages too.
    Mentions,
    /// Nothing.
    Nothing,
}

impl From<Level> for NotifyLevel {
    fn from(level: Level) -> Self {
        match level {
            Level::Every => Self::Every,
            Level::Mentions => Self::Mentions,
            Level::Nothing => Self::Nothing,
        }
    }
}

impl From<NotifyLevel> for Level {
    fn from(level: NotifyLevel) -> Self {
        match level {
            NotifyLevel::Every => Self::Every,
            NotifyLevel::Mentions => Self::Mentions,
            NotifyLevel::Nothing => Self::Nothing,
        }
    }
}

/// How a message that notifies does so (design 41's outcomes other than silent).
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum NotifyOutcome {
    /// A channel message that notifies only because the channel is on every message.
    Chatter,
    /// A channel message that mentions this account.
    Mention,
    /// A direct message.
    Direct,
}

impl NotifyOutcome {
    /// The outcome, unless the message notifies nothing.
    pub(crate) const fn of(outcome: Outcome) -> Option<Self> {
        match outcome {
            Outcome::Silent => None,
            Outcome::Chatter => Some(Self::Chatter),
            Outcome::Mention => Some(Self::Mention),
            Outcome::Direct => Some(Self::Direct),
        }
    }
}

/// Where a network's rules are kept.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum NotifySource {
    /// The account on the server, which pushes by them.
    Server,
    /// This device, which applies them only while the app is open.
    Device,
}

/// Whether the rules the UI shows are the stored ones.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum NotifySaveState {
    /// Stored.
    Saved,
    /// Shown already, still being stored.
    Saving,
    /// The last change couldn't be stored and was undone.
    Failed {
        /// Why it couldn't be stored.
        message_key: EngineMessageKey,
    },
    /// The last change would have passed the key's size budget and was undone.
    Full,
    /// The stored rules are in a newer format, which this engine never overwrites.
    NewerFormat,
}

/// A conversation the rules name, by its casefolded name.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum NotifyConversation {
    /// A channel.
    Channel {
        /// Casefolded channel name.
        name: String,
    },
    /// A direct message.
    Direct {
        /// Casefolded peer nick.
        nick: String,
    },
}

impl From<&NameKey> for NotifyConversation {
    fn from(key: &NameKey) -> Self {
        match key {
            NameKey::Channel(channel) => Self::Channel {
                name: channel.key().into(),
            },
            NameKey::Direct(nick) => Self::Direct {
                nick: nick.key().into(),
            },
        }
    }
}

/// A conversation that doesn't follow the network level, open here or not.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
pub struct NotifyException {
    /// The conversation.
    pub conversation: NotifyConversation,
    /// Its own level; always absent for a direct message, which only has mute.
    pub level: Option<NotifyLevel>,
    /// Whether it is muted.
    pub muted: bool,
}

/// How one open conversation notifies.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
pub struct ConversationNotify {
    /// The conversation as the rules name it, so its exception can be found.
    pub conversation: NotifyConversation,
    /// The level that applies to it.
    pub effective: NotifyLevel,
    /// Its own level; always absent for a direct message, which only has mute.
    pub set: Option<NotifyLevel>,
    /// The network's level, which applies while it has none of its own.
    pub network: NotifyLevel,
    /// Whether it is muted. With `set`, whether it is an exception.
    pub muted: bool,
}

/// One network's rules.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
pub struct NotifyRules {
    /// Where they are kept.
    pub source: NotifySource,
    /// The level that applies while none is chosen.
    pub default: NotifyLevel,
    /// The chosen network level.
    pub level: Option<NotifyLevel>,
    /// Whether they are stored.
    pub save: NotifySaveState,
    /// Exceptions: channels, then direct messages, each sorted by name.
    pub exceptions: Vec<NotifyException>,
}

/// One requested change to a network's rules.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum NotifyChange {
    /// Choose the network level.
    NetworkLevel {
        /// The new level.
        level: NotifyLevel,
    },
    /// Give a channel its own level, or none to follow the network, open here or not.
    ConversationLevel {
        /// The channel.
        conversation: NotifyConversation,
        /// The new level.
        level: Option<NotifyLevel>,
    },
    /// Mute or unmute a channel or direct message, open here or not.
    Mute {
        /// The conversation.
        conversation: NotifyConversation,
        /// Whether to mute.
        muted: bool,
    },
    /// Make a conversation follow the network again, open here or not.
    Reset {
        /// The exception's conversation.
        conversation: NotifyConversation,
    },
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use weblounge_notify_rules::Level;

    use super::{NotifyChange, NotifyConversation, NotifyLevel, NotifySaveState};
    use crate::EngineMessageKey;

    #[test]
    fn changes_use_the_documented_wire_shape() {
        let changes = [
            (
                json!({
                    "kind": "conversation_level",
                    "conversation": { "kind": "channel", "name": "#ops" },
                    "level": null
                }),
                NotifyChange::ConversationLevel {
                    conversation: NotifyConversation::Channel {
                        name: "#ops".into(),
                    },
                    level: None,
                },
            ),
            (
                json!({
                    "kind": "mute",
                    "conversation": { "kind": "direct", "nick": "bender" },
                    "muted": true
                }),
                NotifyChange::Mute {
                    conversation: NotifyConversation::Direct {
                        nick: "bender".into(),
                    },
                    muted: true,
                },
            ),
            (
                json!({ "kind": "reset", "conversation": { "kind": "direct", "nick": "bender" } }),
                NotifyChange::Reset {
                    conversation: NotifyConversation::Direct {
                        nick: "bender".into(),
                    },
                },
            ),
        ];
        for (wire, change) in changes {
            assert_eq!(
                serde_json::from_value::<NotifyChange>(wire).expect("decodes"),
                change
            );
        }
        assert_eq!(
            serde_json::to_value(NotifySaveState::Failed {
                message_key: EngineMessageKey::Offline
            })
            .expect("encodes"),
            json!({ "state": "failed", "message_key": "engine.offline" })
        );
    }

    #[test]
    fn levels_convert_both_ways() {
        for level in Level::ALL {
            assert_eq!(Level::from(NotifyLevel::from(level)), level);
        }
    }
}

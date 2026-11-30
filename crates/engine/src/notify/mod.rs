//! A network's notification rules: where they live, how they are saved and what the UI sees
//! (design 41). The rules themselves, their key codec and decisions are
//! `weblounge_notify_rules`.

pub(crate) mod device;
mod edit;
mod effective;
mod mention;
mod network;
mod source;
mod sync;
mod view;

pub(crate) use edit::Edit;
pub(crate) use effective::EffectiveRules;
pub(crate) use mention::mentions_self;
pub(crate) use network::NetworkRules;
pub(crate) use source::Source;
use sync::RulesSync;
pub(crate) use sync::retry_delay;
pub use view::{
    ConversationNotify, NotifyChange, NotifyConversation, NotifyException, NotifyLevel,
    NotifyOutcome, NotifyRules, NotifySaveState, NotifySource,
};

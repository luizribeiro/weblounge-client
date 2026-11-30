//! A network's notification rules: where they live, how they are saved and what the UI sees
//! (design 41). The rules themselves, their key codec and decisions are
//! `weblounge_notify_rules`.

#[allow(dead_code, reason = "the runtime keeps device rules in a later commit")]
pub(crate) mod device;
#[allow(dead_code, reason = "the runtime applies edits in a later commit")]
mod edit;
#[allow(dead_code, reason = "the runtime detects the source in a later commit")]
mod source;
mod view;

pub use view::{
    ConversationNotify, NotifyChange, NotifyConversation, NotifyException, NotifyLevel,
    NotifyRules, NotifySaveState, NotifySource,
};

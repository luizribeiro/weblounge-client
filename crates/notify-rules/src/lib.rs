//! Notification rules for the `weblounge.org/notify` metadata key: the rule types, the key's
//! codec and the decision whether a line notifies (design 41).
//!
//! Pure, with no I/O, so the engine, the service worker and the iOS notification service
//! extension all link it. Names are used as given: callers casefold them.

mod level;
mod name;
mod rules;

pub use level::Level;
pub use name::{FoldedName, InvalidName};
pub use rules::{ConversationRule, Rules};

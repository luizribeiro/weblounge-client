//! Notification rules for the `weblounge.org/notify` metadata key: the rule types, the key's
//! codec and the decision whether a line notifies (design 41).
//!
//! Pure, with no I/O, so the engine, the service worker and the iOS notification service
//! extension all link it. Names are used as given: callers casefold them.

mod decide;
mod decode;
mod encode;
mod level;
mod mentions;
mod name;
mod rules;
mod wire;

pub use decide::{Conversation, LineFacts, Outcome, decide};
pub use decode::decode;
pub use encode::{KeyWrite, Refusal, VALUE_BUDGET_BYTES, encode};
pub use level::Level;
pub use mentions::mentions_self;
pub use name::{FoldedName, InvalidName};
pub use rules::{ConversationRule, Rules};

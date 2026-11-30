use std::collections::BTreeMap;

use crate::{FoldedName, Level};

/// A conversation's own rule. It exists only when it differs from the default.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ConversationRule {
    level: Option<Level>,
    muted: bool,
}

impl ConversationRule {
    /// The rule, or `None` when it would be the default (no level and not muted).
    #[must_use]
    pub const fn new(level: Option<Level>, muted: bool) -> Option<Self> {
        match (level, muted) {
            (None, false) => None,
            _ => Some(Self { level, muted }),
        }
    }

    /// The conversation's own level; `None` falls back to the network's.
    #[must_use]
    pub const fn level(self) -> Option<Level> {
        self.level
    }

    /// Whether the conversation is muted.
    #[must_use]
    pub const fn muted(self) -> bool {
        self.muted
    }
}

/// One account's rules on one network.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Rules {
    /// The network level; `None` is the server's default.
    pub level: Option<Level>,
    /// Conversations that differ from the default, sorted bytewise by name.
    pub conversations: BTreeMap<FoldedName, ConversationRule>,
}

impl Rules {
    /// The conversation's own rule, if it has one.
    #[must_use]
    pub fn conversation(&self, name: &str) -> Option<ConversationRule> {
        self.conversations.get(name).copied()
    }

    /// Sets a conversation's rule, removing it when it becomes the default.
    pub fn set_conversation(&mut self, name: FoldedName, level: Option<Level>, muted: bool) {
        match ConversationRule::new(level, muted) {
            Some(rule) => self.conversations.insert(name, rule),
            None => self.conversations.remove(&name),
        };
    }
}

#[cfg(test)]
#[path = "rules_tests.rs"]
mod tests;

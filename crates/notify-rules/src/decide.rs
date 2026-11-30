use crate::{ConversationRule, FoldedName, Level, Rules};

/// Where a line was said.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Conversation<'a> {
    /// A channel, by its casefolded name.
    Channel(&'a FoldedName),
    /// A direct message, by the other side's casefolded nick.
    Direct(&'a FoldedName),
}

/// What the recipient's side knows about a PRIVMSG, NOTICE or ACTION line.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LineFacts {
    /// The recipient sent it.
    pub own: bool,
    /// It mentions the recipient (see [`crate::mentions_self`]).
    pub mentions_self: bool,
}

/// How a line notifies. Anything but [`Outcome::Silent`] notifies.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// No notification; the line still counts as unread.
    Silent,
    /// A channel line that notifies only because the channel is on every message.
    Chatter,
    /// A channel line that mentions the recipient.
    Mention,
    /// A direct message.
    Direct,
}

/// Decides how a line notifies the account whose rules these are, given the server's default
/// level.
#[must_use]
pub fn decide(
    rules: &Rules,
    default: Level,
    conversation: Conversation<'_>,
    line: LineFacts,
) -> Outcome {
    if line.own {
        return Outcome::Silent;
    }
    let network = rules.level.unwrap_or(default);
    match conversation {
        Conversation::Direct(name) => decide_direct(rules.conversation(name.as_str()), network),
        Conversation::Channel(name) => decide_channel(
            rules.conversation(name.as_str()),
            network,
            line.mentions_self,
        ),
    }
}

/// A direct message has no level of its own, only mute.
fn decide_direct(rule: Option<ConversationRule>, network: Level) -> Outcome {
    let muted = rule.is_some_and(ConversationRule::muted);
    if muted || network == Level::Nothing {
        Outcome::Silent
    } else {
        Outcome::Direct
    }
}

/// Mute silences a channel's chatter, never a mention.
fn decide_channel(rule: Option<ConversationRule>, network: Level, mention: bool) -> Outcome {
    let level = rule.and_then(ConversationRule::level).unwrap_or(network);
    let muted = rule.is_some_and(ConversationRule::muted);
    match (mention, level) {
        (_, Level::Nothing) => Outcome::Silent,
        (true, _) => Outcome::Mention,
        (false, Level::Every) if !muted => Outcome::Chatter,
        (false, _) => Outcome::Silent,
    }
}

#[cfg(test)]
#[path = "decide_tests.rs"]
mod tests;

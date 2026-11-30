use std::time::Duration;

/// How long a conversation's chatter must stay quiet before its next line sounds again.
pub const QUIET_SPELL: Duration = Duration::from_mins(5);

/// Which of its conversation's notifications a notifying line lands in. A conversation shows at
/// most one of each, so clearing its chatter never closes a mention.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stream {
    /// [`crate::Outcome::Chatter`]: lines that notify only because their channel is on every
    /// message, stacked into one notification that is replaced as lines arrive.
    Chatter,
    /// [`crate::Outcome::Mention`] and [`crate::Outcome::Direct`], which always sound.
    Alert,
}

impl Stream {
    /// The name notification data carries.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Chatter => "chatter",
            Self::Alert => "alert",
        }
    }
}

/// Whether a line's notification sounds. `shown_chatter_ms` is the server time of the line its
/// conversation's chatter notification still shows, if any: one read or dismissed since is gone,
/// so the next line sounds. Times are milliseconds since the Unix epoch.
#[must_use]
pub fn sounds(stream: Stream, line_ms: u64, shown_chatter_ms: Option<u64>) -> bool {
    match stream {
        Stream::Alert => true,
        Stream::Chatter => {
            shown_chatter_ms.is_none_or(|shown| line_ms.saturating_sub(shown) >= quiet_spell_ms())
        }
    }
}

fn quiet_spell_ms() -> u64 {
    u64::try_from(QUIET_SPELL.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
#[path = "stack_tests.rs"]
mod tests;

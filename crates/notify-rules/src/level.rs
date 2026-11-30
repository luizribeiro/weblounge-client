/// How much a conversation, or a whole network, notifies.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Level {
    /// Every message.
    Every,
    /// Mentions, and direct messages at network level.
    Mentions,
    /// Nothing at all.
    Nothing,
}

impl Level {
    /// Every level, in the order the key lists their conversations.
    pub const ALL: [Self; 3] = [Self::Every, Self::Mentions, Self::Nothing];

    /// The level's letter in the key and in ISUPPORT `weblounge.org/NOTIFY`.
    #[must_use]
    pub const fn letter(self) -> char {
        match self {
            Self::Every => 'a',
            Self::Mentions => 'm',
            Self::Nothing => 'n',
        }
    }

    /// The level written as exactly one letter, if it is one.
    #[must_use]
    pub fn from_letter(letter: &str) -> Option<Self> {
        let mut chars = letter.chars();
        match (chars.next(), chars.next()) {
            (Some(letter), None) => Self::ALL.into_iter().find(|level| level.letter() == letter),
            _ => None,
        }
    }
}

#[cfg(test)]
#[path = "level_tests.rs"]
mod tests;

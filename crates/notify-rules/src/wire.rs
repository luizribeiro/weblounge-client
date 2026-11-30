use crate::Level;

/// The only format version this crate reads and writes.
pub(crate) const VERSION: &str = "1";

/// One space-separated field of a version 1 value.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Field<'a> {
    /// `l=`: the network level letter.
    NetworkLevel(&'a str),
    /// `a=`, `m=` or `n=`: conversations on that level.
    ConversationLevel(Level, &'a str),
    /// `q=`: muted conversations.
    Muted(&'a str),
    /// Any other token, kept verbatim.
    Unknown(&'a str),
}

impl<'a> Field<'a> {
    fn parse(token: &'a str) -> Self {
        let Some((name, items)) = token.split_once('=') else {
            return Self::Unknown(token);
        };
        match name {
            "l" => Self::NetworkLevel(items),
            "q" => Self::Muted(items),
            _ => Level::from_letter(name).map_or(Self::Unknown(token), |level| {
                Self::ConversationLevel(level, items)
            }),
        }
    }
}

/// The fields of `value`, or `None` when its version isn't exactly [`VERSION`].
pub(crate) fn fields(value: &str) -> Option<impl Iterator<Item = Field<'_>>> {
    let mut tokens = value.split(' ');
    (tokens.next() == Some(VERSION))
        .then(|| tokens.filter(|token| !token.is_empty()).map(Field::parse))
}

/// The non-empty comma-separated items of a field.
pub(crate) fn items(list: &str) -> impl Iterator<Item = &str> {
    list.split(',').filter(|item| !item.is_empty())
}

#[cfg(test)]
#[path = "wire_tests.rs"]
mod tests;

use std::borrow::Borrow;

/// A channel name or DM peer nick, casefolded by the caller with the server's casemapping.
///
/// Only checked for the key's delimiters: it is never empty and holds no space or comma.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct FoldedName(String);

/// Why a string can't be a [`FoldedName`].
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum InvalidName {
    /// The name was empty.
    #[error("a conversation name can't be empty")]
    Empty,
    /// The name held a delimiter of the key.
    #[error("a conversation name can't contain {0:?}")]
    Delimiter(char),
}

impl FoldedName {
    /// Accepts a casefolded name that the key can hold.
    ///
    /// # Errors
    ///
    /// [`InvalidName`] when the name is empty or holds a space or comma.
    pub fn new(name: impl Into<String>) -> Result<Self, InvalidName> {
        let name = name.into();
        if name.is_empty() {
            return Err(InvalidName::Empty);
        }
        match name.chars().find(|c| matches!(c, ' ' | ',')) {
            Some(delimiter) => Err(InvalidName::Delimiter(delimiter)),
            None => Ok(Self(name)),
        }
    }

    /// The name as stored.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl Borrow<str> for FoldedName {
    fn borrow(&self) -> &str {
        &self.0
    }
}

#[cfg(test)]
#[path = "name_tests.rs"]
mod tests;

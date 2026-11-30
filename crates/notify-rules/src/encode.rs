use crate::wire::{self, Field, VERSION};
use crate::{ConversationRule, Level, Rules};

/// The largest value the key may hold, in bytes: Ergo caps key plus value at 350 so a reply
/// fits one line.
pub const VALUE_BUDGET_BYTES: usize = 330;

/// What to do with the key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum KeyWrite {
    /// Write this value.
    Set(String),
    /// Remove the key: the rules are all default and nothing else is stored.
    Delete,
}

/// Why a change can't be written.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum Refusal {
    /// The value would pass [`VALUE_BUDGET_BYTES`].
    #[error("the rules don't fit in {VALUE_BUDGET_BYTES} bytes")]
    Budget,
    /// The stored value isn't version 1, so rewriting it could lose what it holds.
    #[error("the stored rules are in a newer format")]
    NewerFormat,
}

/// Encodes `rules` canonically over the stored value `previous`, keeping its unknown fields
/// verbatim and in order after the known ones. An empty `previous` is an absent key.
///
/// # Errors
///
/// [`Refusal`] when the value would pass the budget or `previous` isn't version 1.
pub fn encode(rules: &Rules, previous: Option<&str>) -> Result<KeyWrite, Refusal> {
    let unknown = unknown_fields(previous.unwrap_or_default())?;
    let fields: Vec<String> = known_fields(rules)
        .chain(unknown.into_iter().map(str::to_owned))
        .collect();
    if fields.is_empty() {
        return Ok(KeyWrite::Delete);
    }
    let value = format!("{VERSION} {}", fields.join(" "));
    if value.len() > VALUE_BUDGET_BYTES {
        return Err(Refusal::Budget);
    }
    Ok(KeyWrite::Set(value))
}

fn unknown_fields(previous: &str) -> Result<Vec<&str>, Refusal> {
    if previous.is_empty() {
        return Ok(Vec::new());
    }
    let fields = wire::fields(previous).ok_or(Refusal::NewerFormat)?;
    Ok(fields
        .filter_map(|field| match field {
            Field::Unknown(token) => Some(token),
            _ => None,
        })
        .collect())
}

fn known_fields(rules: &Rules) -> impl Iterator<Item = String> {
    let network = rules.level.map(|level| format!("l={}", level.letter()));
    let levels = Level::ALL.into_iter().filter_map(move |level| {
        list_field(level.letter(), rules, |rule| rule.level() == Some(level))
    });
    let muted = list_field('q', rules, ConversationRule::muted);
    network.into_iter().chain(levels).chain(muted)
}

fn list_field(
    name: char,
    rules: &Rules,
    include: impl Fn(ConversationRule) -> bool,
) -> Option<String> {
    let names: Vec<&str> = rules
        .conversations
        .iter()
        .filter(|(_, rule)| include(**rule))
        .map(|(name, _)| name.as_str())
        .collect();
    (!names.is_empty()).then(|| format!("{name}={}", names.join(",")))
}

#[cfg(test)]
#[path = "encode_tests.rs"]
mod tests;

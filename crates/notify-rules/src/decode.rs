use crate::wire::{self, Field};
use crate::{FoldedName, Level, Rules};

/// Decodes the key's value (`""` when the key is absent).
///
/// Tolerant: unknown fields and level letters are ignored, a name in several level fields takes
/// the last, and a value whose version isn't `1` reads as default rules.
#[must_use]
pub fn decode(value: &str) -> Rules {
    let mut rules = Rules::default();
    for field in wire::fields(value).into_iter().flatten() {
        match field {
            Field::NetworkLevel(letter) => {
                rules.level = Level::from_letter(letter).or(rules.level);
            }
            Field::ConversationLevel(level, list) => {
                update_each(&mut rules, list, |_, muted| (Some(level), muted));
            }
            Field::Muted(list) => update_each(&mut rules, list, |level, _| (level, true)),
            Field::Unknown(_) => {}
        }
    }
    rules
}

fn update_each(
    rules: &mut Rules,
    list: &str,
    update: impl Fn(Option<Level>, bool) -> (Option<Level>, bool),
) {
    for name in wire::items(list).filter_map(|item| FoldedName::new(item).ok()) {
        let (level, muted) = rules
            .conversation(name.as_str())
            .map_or((None, false), |rule| (rule.level(), rule.muted()));
        let (level, muted) = update(level, muted);
        rules.set_conversation(name, level, muted);
    }
}

#[cfg(test)]
#[path = "decode_tests.rs"]
mod tests;

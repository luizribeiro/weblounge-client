use super::decode;
use crate::{ConversationRule, Level};

#[test]
fn a_level_after_a_mute_keeps_the_mute() {
    let rules = decode("1 q=#ops a=#ops");
    assert_eq!(
        rules.conversation("#ops"),
        ConversationRule::new(Some(Level::Every), true)
    );
}

#[test]
fn known_names_without_equals_are_ignored() {
    let rules = decode("1 l=m l q");
    assert_eq!(rules.level, Some(Level::Mentions));
    assert!(rules.conversations.is_empty());
}

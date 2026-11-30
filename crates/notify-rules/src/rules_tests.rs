use super::{ConversationRule, Rules};
use crate::{FoldedName, Level};

fn name(name: &str) -> FoldedName {
    FoldedName::new(name).expect("valid name")
}

#[test]
fn default_conversation_rule_does_not_exist() {
    assert_eq!(ConversationRule::new(None, false), None);
    let muted = ConversationRule::new(None, true).expect("muted rule");
    assert_eq!((muted.level(), muted.muted()), (None, true));
    let every = ConversationRule::new(Some(Level::Every), false).expect("level rule");
    assert_eq!((every.level(), every.muted()), (Some(Level::Every), false));
}

#[test]
fn set_conversation_removes_a_rule_set_back_to_default() {
    let mut rules = Rules::default();
    rules.set_conversation(name("#ops"), Some(Level::Mentions), true);
    assert_eq!(
        rules.conversation("#ops"),
        ConversationRule::new(Some(Level::Mentions), true)
    );

    rules.set_conversation(name("#ops"), None, false);
    assert_eq!(rules, Rules::default());
}

#[test]
fn conversation_lookup_is_case_sensitive() {
    let mut rules = Rules::default();
    rules.set_conversation(name("#ops"), None, true);
    assert_eq!(rules.conversation("#OPS"), None);
}

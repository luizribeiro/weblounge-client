use super::{Conversation, LineFacts, Outcome, decide};
use crate::{FoldedName, Level, Rules};

fn name(name: &str) -> FoldedName {
    FoldedName::new(name).expect("valid name")
}

fn all_rule_combinations_for(name: &FoldedName) -> impl Iterator<Item = Rules> {
    let levels = [
        None,
        Some(Level::Every),
        Some(Level::Mentions),
        Some(Level::Nothing),
    ];
    levels.into_iter().flat_map(move |network| {
        levels.into_iter().flat_map(move |own| {
            [false, true].into_iter().map(move |muted| {
                let mut rules = Rules {
                    level: network,
                    ..Rules::default()
                };
                rules.set_conversation(name.clone(), own, muted);
                rules
            })
        })
    })
}

#[test]
fn own_lines_never_notify() {
    let ops = name("#ops");
    for rules in all_rule_combinations_for(&ops) {
        for default in Level::ALL {
            for conversation in [Conversation::Channel(&ops), Conversation::Direct(&ops)] {
                for mentions_self in [false, true] {
                    let line = LineFacts {
                        own: true,
                        mentions_self,
                    };
                    assert_eq!(
                        decide(&rules, default, conversation, line),
                        Outcome::Silent,
                        "{rules:?} {default:?} {conversation:?} {line:?}"
                    );
                }
            }
        }
    }
}

#[test]
fn rules_match_names_exactly() {
    let mut rules = Rules::default();
    rules.set_conversation(name("#ops"), None, true);
    let line = LineFacts {
        own: false,
        mentions_self: false,
    };
    let unfolded = name("#OPS");
    assert_eq!(
        decide(&rules, Level::Every, Conversation::Channel(&unfolded), line),
        Outcome::Chatter
    );
}

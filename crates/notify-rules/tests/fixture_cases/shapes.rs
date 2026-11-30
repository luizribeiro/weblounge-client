use std::collections::BTreeMap;

use serde::Deserialize;
use weblounge_notify_rules::{FoldedName, Level, Rules};

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FixtureLevel {
    Every,
    Mentions,
    Nothing,
}

impl From<FixtureLevel> for Level {
    fn from(level: FixtureLevel) -> Self {
        match level {
            FixtureLevel::Every => Self::Every,
            FixtureLevel::Mentions => Self::Mentions,
            FixtureLevel::Nothing => Self::Nothing,
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FixtureConversation {
    level: Option<FixtureLevel>,
    muted: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FixtureRules {
    level: Option<FixtureLevel>,
    conversations: BTreeMap<String, FixtureConversation>,
}

impl From<FixtureRules> for Rules {
    fn from(fixture: FixtureRules) -> Self {
        let mut rules = Self {
            level: fixture.level.map(Level::from),
            ..Self::default()
        };
        for (name, conversation) in fixture.conversations {
            let name = FoldedName::new(name).expect("fixture names are valid");
            rules.set_conversation(
                name,
                conversation.level.map(Level::from),
                conversation.muted,
            );
        }
        rules
    }
}

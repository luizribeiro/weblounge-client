use serde::Deserialize;
use weblounge_notify_rules::{
    Conversation, FoldedName, Level, LineFacts, Outcome, Rules, decide, decode,
};

use crate::shapes::{FixtureLevel, FixtureRules};
use crate::{expect_eq, run};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum ConversationType {
    Channel,
    Direct,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FixtureTarget {
    #[serde(rename = "type")]
    kind: ConversationType,
    name: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FixtureLine {
    own: bool,
    mentions_self: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum FixtureOutcome {
    Silent,
    Chatter,
    Mention,
    Direct,
}

impl From<FixtureOutcome> for Outcome {
    fn from(outcome: FixtureOutcome) -> Self {
        match outcome {
            FixtureOutcome::Silent => Self::Silent,
            FixtureOutcome::Chatter => Self::Chatter,
            FixtureOutcome::Mention => Self::Mention,
            FixtureOutcome::Direct => Self::Direct,
        }
    }
}

#[derive(Deserialize)]
#[serde(untagged)]
enum RulesSource {
    Rules { rules: FixtureRules },
    Value { value: String },
}

impl From<RulesSource> for Rules {
    fn from(source: RulesSource) -> Self {
        match source {
            RulesSource::Rules { rules } => rules.into(),
            RulesSource::Value { value } => decode(&value),
        }
    }
}

#[derive(Deserialize)]
struct DecideCase {
    #[serde(flatten)]
    rules: RulesSource,
    default: FixtureLevel,
    conversation: FixtureTarget,
    line: FixtureLine,
    expected: FixtureOutcome,
}

#[test]
fn decide_cases() {
    run("decide", |case: DecideCase| {
        let name = FoldedName::new(case.conversation.name).expect("fixture names are valid");
        let conversation = match case.conversation.kind {
            ConversationType::Channel => Conversation::Channel(&name),
            ConversationType::Direct => Conversation::Direct(&name),
        };
        let line = LineFacts {
            own: case.line.own,
            mentions_self: case.line.mentions_self,
        };
        expect_eq(
            &format!(
                "decide(rules, {:?}, {conversation:?}, {line:?})",
                case.default
            ),
            &decide(
                &Rules::from(case.rules),
                Level::from(case.default),
                conversation,
                line,
            ),
            &case.expected.into(),
        )
    });
}

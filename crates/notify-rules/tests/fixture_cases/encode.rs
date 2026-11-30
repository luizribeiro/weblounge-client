use serde::Deserialize;
use weblounge_notify_rules::{KeyWrite, Refusal, Rules, VALUE_BUDGET_BYTES, encode};

use crate::shapes::FixtureRules;
use crate::{FIXTURE, expect_eq, run};

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum FixtureRefusal {
    Budget,
    NewerFormat,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
enum FixtureWrite {
    Set { value: String },
    Delete,
    Refuse { reason: FixtureRefusal },
}

impl From<FixtureWrite> for Result<KeyWrite, Refusal> {
    fn from(write: FixtureWrite) -> Self {
        match write {
            FixtureWrite::Set { value } => Ok(KeyWrite::Set(value)),
            FixtureWrite::Delete => Ok(KeyWrite::Delete),
            FixtureWrite::Refuse { reason } => Err(match reason {
                FixtureRefusal::Budget => Refusal::Budget,
                FixtureRefusal::NewerFormat => Refusal::NewerFormat,
            }),
        }
    }
}

#[derive(Deserialize)]
struct EncodeCase {
    rules: FixtureRules,
    previous: Option<String>,
    expected: FixtureWrite,
}

#[test]
fn encode_cases() {
    run("encode", |case: EncodeCase| {
        expect_eq(
            &format!("encode(rules, {:?})", case.previous),
            &encode(&Rules::from(case.rules), case.previous.as_deref()),
            &case.expected.into(),
        )
    });
}

#[test]
fn fixture_budget_matches_the_crate() {
    #[derive(Deserialize)]
    struct Budget {
        value_budget_bytes: usize,
    }
    let fixture: Budget = serde_json::from_str(FIXTURE).expect("fixture parses");
    assert_eq!(fixture.value_budget_bytes, VALUE_BUDGET_BYTES);
}

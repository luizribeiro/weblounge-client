use serde::Deserialize;
use weblounge_notify_rules::{Rules, decode};

use crate::shapes::FixtureRules;
use crate::{expect_eq, run};

#[derive(Deserialize)]
struct DecodeCase {
    value: String,
    expected: FixtureRules,
}

#[test]
fn decode_cases() {
    run("decode", |case: DecodeCase| {
        expect_eq(
            &format!("decode({:?})", case.value),
            &decode(&case.value),
            &Rules::from(case.expected),
        )
    });
}

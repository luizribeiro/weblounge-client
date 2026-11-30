use serde::Deserialize;
use weblounge_notify_rules::mentions_self;

use crate::{expect_eq, run};

#[derive(Deserialize)]
struct MentionsCase {
    text: String,
    me: String,
    expected: bool,
}

#[test]
fn mentions_cases() {
    run("mentions", |case: MentionsCase| {
        expect_eq(
            &format!("mentions_self({:?}, {:?})", case.text, case.me),
            &mentions_self(&case.text, &case.me),
            &case.expected,
        )
    });
}

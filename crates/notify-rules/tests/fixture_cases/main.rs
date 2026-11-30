//! Runs every case of the shared fixture, `tests/fixtures/cases.json`, a verbatim copy of Ergo's
//! `irc/notifyrules/testdata/cases.json`; its schema is `README.md` beside it.

mod decide;
mod decode;
mod encode;
mod mentions;
mod shapes;

use std::fmt::Debug;

use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

const FIXTURE: &str = include_str!("../fixtures/cases.json");

#[derive(Deserialize)]
struct Fixture {
    version: u32,
    cases: Vec<Value>,
}

fn all_cases() -> Vec<Value> {
    let fixture: Fixture = serde_json::from_str(FIXTURE).expect("fixture parses");
    assert_eq!(fixture.version, 1, "unsupported fixture version");
    fixture.cases
}

fn field<'a>(case: &'a Value, key: &str) -> &'a str {
    case[key]
        .as_str()
        .unwrap_or_else(|| panic!("a case has no string {key}: {case}"))
}

/// Runs `check` on every case of `kind` and fails with all the cases that didn't pass.
fn run<T: DeserializeOwned>(kind: &str, check: impl Fn(T) -> Result<(), String>) {
    let cases: Vec<Value> = all_cases()
        .into_iter()
        .filter(|case| field(case, "kind") == kind)
        .collect();
    assert!(!cases.is_empty(), "the fixture has no {kind} cases");
    let total = cases.len();
    let failures: Vec<String> = cases
        .into_iter()
        .filter_map(|case| {
            let name = field(&case, "name").to_owned();
            let case =
                serde_json::from_value(case).unwrap_or_else(|error| panic!("{name}: {error}"));
            check(case).err().map(|error| format!("{name}: {error}"))
        })
        .collect();
    assert!(
        failures.is_empty(),
        "{} of {total} {kind} cases failed:\n{}",
        failures.len(),
        failures.join("\n")
    );
}

#[test]
fn every_case_has_a_run_kind_and_a_unique_name() {
    let mut names = std::collections::BTreeSet::new();
    for case in all_cases() {
        let name = field(&case, "name");
        assert!(names.insert(name.to_owned()), "duplicate case {name}");
        assert!(
            ["decode", "encode", "decide", "mentions"].contains(&field(&case, "kind")),
            "{name} has a kind no test runs"
        );
    }
}

fn expect_eq<T: PartialEq + Debug>(call: &str, got: &T, expected: &T) -> Result<(), String> {
    if got == expected {
        Ok(())
    } else {
        Err(format!("{call} = {got:?}, expected {expected:?}"))
    }
}

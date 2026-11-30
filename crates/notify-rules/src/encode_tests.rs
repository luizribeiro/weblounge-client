use super::{KeyWrite, Refusal, VALUE_BUDGET_BYTES, encode};
use crate::{FoldedName, Level, Rules, decode};

fn muted(names: &[&str]) -> Rules {
    let mut rules = Rules::default();
    for name in names {
        let name = FoldedName::new(*name).expect("valid name");
        rules.set_conversation(name, None, true);
    }
    rules
}

fn set(value: &str) -> KeyWrite {
    KeyWrite::Set(value.to_owned())
}

#[test]
fn an_empty_previous_value_is_an_absent_key() {
    assert_eq!(encode(&muted(&["#ops"]), Some("")), Ok(set("1 q=#ops")));
    assert_eq!(encode(&Rules::default(), Some("")), Ok(KeyWrite::Delete));
}

#[test]
fn previous_known_fields_never_survive() {
    let previous = "1 l=n a=#a m=#m n=#n q=#q l=a,n";
    assert_eq!(
        encode(&Rules::default(), Some(previous)),
        Ok(KeyWrite::Delete)
    );
}

#[test]
fn previous_empty_tokens_are_dropped_and_bare_names_kept() {
    let rules = Rules {
        level: Some(Level::Every),
        ..Rules::default()
    };
    assert_eq!(
        encode(&rules, Some("1  l x=1  q ")),
        Ok(set("1 l=a l x=1 q"))
    );
}

#[test]
fn every_unreadable_previous_value_is_refused() {
    for previous in [" 1", "1x", "10", "x=1"] {
        assert_eq!(
            encode(&Rules::default(), Some(previous)),
            Err(Refusal::NewerFormat),
            "{previous:?}"
        );
    }
}

#[test]
fn a_value_of_exactly_the_budget_fits() {
    let name = format!("#{}", "x".repeat(VALUE_BUDGET_BYTES - "1 q=#".len()));
    let Ok(KeyWrite::Set(value)) = encode(&muted(&[&name]), None) else {
        panic!("expected a value");
    };
    assert_eq!(value.len(), VALUE_BUDGET_BYTES);

    let longer = format!("{name}x");
    assert_eq!(encode(&muted(&[&longer]), None), Err(Refusal::Budget));
}

#[test]
fn the_budget_counts_bytes_not_characters() {
    let name = format!("#{}", "é".repeat(163));
    assert_eq!(encode(&muted(&[&name]), None), Err(Refusal::Budget));
}

#[test]
fn encoding_round_trips_through_decode() {
    let value = "1 l=m a=#ops m=#b n=#zz q=#b,#random,bender";
    assert_eq!(encode(&decode(value), None), Ok(set(value)));
}

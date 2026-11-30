use super::{Field, fields, items};
use crate::Level;

fn parsed(value: &str) -> Option<Vec<Field<'_>>> {
    fields(value).map(Iterator::collect)
}

#[test]
fn fields_classify_every_token_kind() {
    assert_eq!(
        parsed("1 l=a a=#x m= n=#y q=#z x=foo zz L=n"),
        Some(vec![
            Field::NetworkLevel("a"),
            Field::ConversationLevel(Level::Every, "#x"),
            Field::ConversationLevel(Level::Mentions, ""),
            Field::ConversationLevel(Level::Nothing, "#y"),
            Field::Muted("#z"),
            Field::Unknown("x=foo"),
            Field::Unknown("zz"),
            Field::Unknown("L=n"),
        ])
    );
}

#[test]
fn a_known_name_without_equals_is_unknown() {
    assert_eq!(
        parsed("1 l q a"),
        Some(vec![
            Field::Unknown("l"),
            Field::Unknown("q"),
            Field::Unknown("a")
        ])
    );
}

#[test]
fn only_the_first_equals_splits_a_field() {
    assert_eq!(parsed("1 q=a=b"), Some(vec![Field::Muted("a=b")]));
}

#[test]
fn fields_need_version_one_first() {
    for value in ["", " 1", "1x", "10", "2 l=a", "l=a 1"] {
        assert_eq!(parsed(value), None, "{value:?}");
    }
    assert_eq!(parsed("1"), Some(vec![]));
}

#[test]
fn items_skip_empty_ones() {
    assert_eq!(items(",#x,,#y,").collect::<Vec<_>>(), ["#x", "#y"]);
    assert_eq!(items("").count(), 0);
}

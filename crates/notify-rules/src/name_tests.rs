use super::{FoldedName, InvalidName};

fn name(name: &str) -> FoldedName {
    FoldedName::new(name).expect("valid name")
}

#[test]
fn folded_name_accepts_channels_and_nicks_as_given() {
    for text in ["#ops", "bender", "#Ops", "#é", "a=b"] {
        assert_eq!(name(text).as_str(), text);
    }
}

#[test]
fn folded_name_refuses_the_key_delimiters() {
    assert_eq!(FoldedName::new(""), Err(InvalidName::Empty));
    assert_eq!(FoldedName::new("#a b"), Err(InvalidName::Delimiter(' ')));
    assert_eq!(FoldedName::new("#a,#b"), Err(InvalidName::Delimiter(',')));
}

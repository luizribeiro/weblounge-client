use super::Level;

#[test]
fn level_letters_round_trip() {
    for level in Level::ALL {
        assert_eq!(Level::from_letter(&level.letter().to_string()), Some(level));
    }
}

#[test]
fn level_from_letter_takes_exactly_one_known_letter() {
    for text in ["", "z", "A", "aa", "a,n", " a"] {
        assert_eq!(Level::from_letter(text), None, "{text:?}");
    }
}

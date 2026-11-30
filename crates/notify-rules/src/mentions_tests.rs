use super::{ends_in_url, is_letter_or_number, mentions_self, to_lower};

#[test]
fn lowercasing_uses_the_simple_mapping() {
    assert_eq!(to_lower("İSTANBUL"), "istanbul");
    assert_eq!(to_lower("ΟΔΟΣ"), "οδοσ");
    assert_eq!(to_lower("\u{212A}ELVIN"), "kelvin");
}

#[test]
fn a_dotted_capital_i_matches_a_plain_i() {
    assert!(mentions_self("İLKER, hi", "ilker"));
}

#[test]
fn a_final_capital_sigma_matches_a_medial_sigma() {
    assert!(mentions_self("ΟΔΟΣ!", "οδοσ"));
}

#[test]
fn overlapping_occurrences_are_each_judged_by_their_neighbours() {
    assert!(mentions_self("x^^^", "^^"));
    assert!(!mentions_self("aaa", "aa"));
    assert!(mentions_self("aaa aa", "aa"));
}

#[test]
fn a_name_repeated_inside_a_url_is_no_mention() {
    assert!(!mentions_self("see https://x/lu/lu", "lu"));
    assert!(!mentions_self("see https://x/lulu", "lu"));
    assert!(mentions_self("https://x/lu/lu lu", "lu"));
}

#[test]
fn marks_and_symbols_are_boundaries_as_in_go() {
    assert!(!is_letter_or_number('\u{0942}'));
    assert!(!is_letter_or_number('Ⓐ'));
    assert!(is_letter_or_number('ª'));
    assert!(is_letter_or_number('²'));
    assert!(mentions_self("रामू", "राम"));
    assert!(mentions_self("aⒶluiz", "luiz"));
    assert!(!mentions_self("luizª", "luiz"));
}

#[test]
fn any_white_space_ends_a_url() {
    assert!(ends_in_url("see https://x/"));
    assert!(!ends_in_url("https://x\u{00A0}"));
    assert!(!ends_in_url("https://x\u{3000}"));
    assert!(!ends_in_url("https://x\t"));
    assert!(!ends_in_url("https://x/\n"));
    assert!(!ends_in_url("://x/"));
    assert!(!ends_in_url("ftp!://x/"));
    assert!(ends_in_url("git+ssh://x/"));
}

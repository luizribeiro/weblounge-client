use unicode_general_category::{GeneralCategory, get_general_category};

/// Whether `text` mentions `folded_name`, a casefolded nick or account, by Ergo's rule
/// (`irc/webpush/highlight.go`): the lowercased text holds the name as a whole word, with `-`,
/// `_`, `|`, letters and digits as word characters, outside a URL. Call it once per name.
#[must_use]
pub fn mentions_self(text: &str, folded_name: &str) -> bool {
    if folded_name.is_empty() {
        return false;
    }
    let text = to_lower(text);
    occurrences(&text, folded_name).any(|start| {
        let before = &text[..start];
        let after = &text[start + folded_name.len()..];
        is_word_boundary(before.chars().next_back())
            && is_word_boundary(after.chars().next())
            && !ends_in_url(before)
    })
}

/// Where `name` starts in `text`, overlapping occurrences included.
fn occurrences<'a>(text: &'a str, name: &'a str) -> impl Iterator<Item = usize> + 'a {
    text.char_indices()
        .map(|(start, _)| start)
        .filter(move |&start| text[start..].starts_with(name))
}

/// Go's `strings.ToLower`: each character's simple lowercase mapping.
fn to_lower(text: &str) -> String {
    text.chars().map(simple_lowercase).collect()
}

/// `char::to_lowercase` applies `SpecialCasing.txt`'s unconditional full mappings, of which only
/// U+0130 is longer than one character, and its simple mapping is the first.
fn simple_lowercase(c: char) -> char {
    c.to_lowercase().next().unwrap_or(c)
}

/// Go's `isWordBoundary`; the text's ends are boundaries.
fn is_word_boundary(c: Option<char>) -> bool {
    match c {
        None => true,
        Some('-' | '_' | '|') => false,
        Some(c) => !is_letter_or_number(c),
    }
}

/// Go's `unicode.IsLetter || unicode.IsNumber`, by general category, which leaves out the
/// marks and symbols that `char::is_alphanumeric` counts as alphabetic.
fn is_letter_or_number(c: char) -> bool {
    matches!(
        get_general_category(c),
        GeneralCategory::UppercaseLetter
            | GeneralCategory::LowercaseLetter
            | GeneralCategory::TitlecaseLetter
            | GeneralCategory::ModifierLetter
            | GeneralCategory::OtherLetter
            | GeneralCategory::DecimalNumber
            | GeneralCategory::LetterNumber
            | GeneralCategory::OtherNumber
    )
}

/// Go's `isURIPrefix`: the last word of `before` holds `://` after a scheme character.
fn ends_in_url(before: &str) -> bool {
    let word = before
        .rfind(char::is_whitespace)
        .map_or(before, |space| &before[space..]);
    word.find("://").is_some_and(|scheme_end| {
        word[..scheme_end]
            .chars()
            .next_back()
            .is_some_and(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'))
    })
}

#[cfg(test)]
#[path = "mentions_tests.rs"]
mod tests;

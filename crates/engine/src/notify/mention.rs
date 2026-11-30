/// Whether `text` mentions this session, by Ergo's push rule, so the row highlight, the mention
/// counts and the notifications agree with what the server pushes (design 41).
pub(crate) fn mentions_self(text: &str, state: &papo::State) -> bool {
    mentions_names(
        text,
        state.nick().as_str(),
        state.account().name().map(papo::AccountName::as_str),
        crate::name_key::casemapping(state),
    )
}

/// The nick, and the account when there is one, each casefolded with the server's casemapping.
fn mentions_names(
    text: &str,
    nick: &str,
    account: Option<&str>,
    casemapping: papo::Casemapping,
) -> bool {
    std::iter::once(nick)
        .chain(account)
        .flat_map(|name| spellings(name, casemapping))
        .any(|name| weblounge_notify_rules::mentions_self(text, &name))
}

/// Under rfc1459 `[` folds to `{`, yet people type a nick as it is shown and the rule only
/// lowercases the text, so the plainly lowercased name counts too.
fn spellings(name: &str, casemapping: papo::Casemapping) -> impl Iterator<Item = String> {
    let folded = casemapping.fold(name).into_owned();
    let lowered = name.to_lowercase();
    let plain = (lowered != folded).then_some(lowered);
    std::iter::once(folded).chain(plain)
}

#[cfg(test)]
mod tests {
    use papo::Casemapping::{Ascii, Precis, Rfc1459};

    use super::mentions_names;

    #[test]
    fn the_nick_or_the_account_mentions_the_session() {
        let cases = [
            ("ana: lunch?", true),
            ("ask anabot, it knows", true),
            ("ANABOT around?", true),
            ("anabotics is a word", false),
            ("hello there", false),
        ];
        for (text, expected) in cases {
            assert_eq!(
                mentions_names(text, "ana", Some("anabot"), Precis),
                expected,
                "{text:?}"
            );
        }
        assert!(!mentions_names("ask anabot", "ana", None, Precis));
    }

    #[test]
    fn names_fold_with_the_server_casemapping() {
        let cases = [
            (Rfc1459, "[Away]", "{away}: hi", true),
            (Rfc1459, "[Away]", "[AWAY]: hi", true),
            (Rfc1459, "a~b", "A^B: hi", true),
            (Ascii, "[away]", "{away}: hi", false),
            (Ascii, "[away]", "[AWAY]: hi", true),
            (Precis, "Ünïcode", "hi ÜNÏCODE: yo", true),
            (Precis, "Foo-Bar", "hey FOO-BAR, around?", true),
        ];
        for (casemapping, nick, text, expected) in cases {
            assert_eq!(
                mentions_names(text, nick, None, casemapping),
                expected,
                "{casemapping}: {nick} in {text:?}"
            );
        }
    }

    #[test]
    fn a_whole_word_outside_a_url_is_a_mention() {
        let cases = [
            ("foo-bar", "foo-bar: hi", true),
            ("foo-bar", "(foo-bar) said \"foo-bar's\" idea!", true),
            ("foo-bar", "@foo-bar?", true),
            ("foo-bar", "foo-barbaz: hi", false),
            ("foo-bar", "foo-bar-baz around", false),
            ("bar", "foo-bar is here", false),
            ("nick|afk", "nick|afk, ping", true),
            ("nick|afk", "nick is afk", false),
            ("a^b", "hey a^b.", true),
            ("weblounge", "see https://weblounge.org/weblounge", false),
            ("weblounge", "https://weblounge.org/x weblounge", true),
            ("weblounge", "weblounge.org is up", true),
        ];
        for (nick, text, expected) in cases {
            assert_eq!(
                mentions_names(text, nick, None, Rfc1459),
                expected,
                "{nick} in {text:?}"
            );
        }
    }
}

use weblounge_notify_rules::{ConversationRule, FoldedName, Level, Rules};

/// One change to a network's rules, applied to whatever value is newest when it is written.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Edit {
    NetworkLevel(Level),
    ChannelLevel(FoldedName, Option<Level>),
    ChannelMute(FoldedName, bool),
    /// A direct message has no level of its own, so any stored one goes with the change.
    DirectMute(FoldedName, bool),
    Reset(FoldedName),
    /// The rules this device kept while the server stored none, which replace the server's.
    Adopt(Rules),
}

impl Edit {
    pub(crate) fn apply(&self, rules: &mut Rules) {
        match self {
            Self::NetworkLevel(level) => rules.level = Some(*level),
            Self::ChannelLevel(name, level) => {
                let muted = rules
                    .conversation(name.as_str())
                    .is_some_and(ConversationRule::muted);
                rules.set_conversation(name.clone(), *level, muted);
            }
            Self::ChannelMute(name, muted) => {
                let level = rules
                    .conversation(name.as_str())
                    .and_then(ConversationRule::level);
                rules.set_conversation(name.clone(), level, *muted);
            }
            Self::DirectMute(name, muted) => rules.set_conversation(name.clone(), None, *muted),
            Self::Reset(name) => rules.set_conversation(name.clone(), None, false),
            Self::Adopt(adopted) => rules.clone_from(adopted),
        }
    }
}

#[cfg(test)]
mod tests {
    use weblounge_notify_rules::{FoldedName, Level, decode};

    use super::Edit;

    fn name(name: &str) -> FoldedName {
        FoldedName::new(name).expect("valid name")
    }

    fn applied(value: &str, edit: &Edit) -> weblounge_notify_rules::Rules {
        let mut rules = decode(value);
        edit.apply(&mut rules);
        rules
    }

    #[test]
    fn a_channel_level_keeps_its_mute_and_a_mute_keeps_its_level() {
        assert_eq!(
            applied(
                "1 q=#ops",
                &Edit::ChannelLevel(name("#ops"), Some(Level::Every))
            ),
            decode("1 a=#ops q=#ops")
        );
        assert_eq!(
            applied("1 n=#ops", &Edit::ChannelMute(name("#ops"), true)),
            decode("1 n=#ops q=#ops")
        );
    }

    #[test]
    fn a_direct_mute_drops_a_stored_level() {
        assert_eq!(
            applied("1 a=bender", &Edit::DirectMute(name("bender"), true)),
            decode("1 q=bender")
        );
        assert_eq!(
            applied("1 a=bender", &Edit::DirectMute(name("bender"), false)),
            decode("1")
        );
    }

    #[test]
    fn reset_removes_the_whole_rule_and_the_network_level_stays() {
        assert_eq!(
            applied("1 l=n m=#ops q=#ops", &Edit::Reset(name("#ops"))),
            decode("1 l=n")
        );
        assert_eq!(
            applied("1 m=#ops", &Edit::NetworkLevel(Level::Nothing)),
            decode("1 l=n m=#ops")
        );
    }

    #[test]
    fn adopting_rules_replaces_the_level_and_every_exception() {
        assert_eq!(
            applied("1 l=a q=#ops", &Edit::Adopt(decode("1 l=n q=#random"))),
            decode("1 l=n q=#random")
        );
    }
}

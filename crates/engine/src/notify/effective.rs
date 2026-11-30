use weblounge_notify_rules::{ConversationRule, Level, Rules};

use super::{ConversationNotify, NotifyLevel};
use crate::name_key::NameKey;

/// A network's shown rules and the level that applies while they choose none.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct EffectiveRules {
    rules: Rules,
    default: Level,
}

impl EffectiveRules {
    pub(crate) const fn new(rules: Rules, default: Level) -> Self {
        Self { rules, default }
    }

    pub(crate) fn network_level(&self) -> Level {
        self.rules.level.unwrap_or(self.default)
    }

    /// A direct message has no level of its own; a stored one is ignored.
    pub(crate) fn conversation(&self, key: &NameKey) -> ConversationNotify {
        let (name, channel) = match key {
            NameKey::Channel(channel) => (channel.key(), true),
            NameKey::Direct(nick) => (nick.key(), false),
        };
        let rule = self.rules.conversation(name);
        let set = rule.and_then(ConversationRule::level).filter(|_| channel);
        ConversationNotify {
            effective: NotifyLevel::from(set.unwrap_or_else(|| self.network_level())),
            set: set.map(NotifyLevel::from),
            muted: rule.is_some_and(ConversationRule::muted),
        }
    }
}

#[cfg(test)]
mod tests {
    use weblounge_notify_rules::{Level, decode};

    use super::EffectiveRules;
    use crate::name_key::NameKey;
    use crate::notify::{ConversationNotify, NotifyLevel};

    const CASEMAPPING: papo::Casemapping = papo::Casemapping::Rfc1459;

    fn channel(name: &str) -> NameKey {
        NameKey::Channel(papo_testing::channel(CASEMAPPING, name))
    }

    fn direct(nick: &str) -> NameKey {
        NameKey::Direct(papo_testing::nick(CASEMAPPING, nick))
    }

    fn notify(effective: NotifyLevel, set: Option<NotifyLevel>, muted: bool) -> ConversationNotify {
        ConversationNotify {
            effective,
            set,
            muted,
        }
    }

    #[test]
    fn a_channel_follows_its_own_level_then_the_network_then_the_default() {
        let rules = EffectiveRules::new(decode("1 l=n a=#ops q=#random"), Level::Every);

        assert_eq!(
            rules.conversation(&channel("#OPS")),
            notify(NotifyLevel::Every, Some(NotifyLevel::Every), false)
        );
        assert_eq!(
            rules.conversation(&channel("#random")),
            notify(NotifyLevel::Nothing, None, true)
        );
        assert_eq!(
            EffectiveRules::new(decode(""), Level::Every).conversation(&channel("#lobby")),
            notify(NotifyLevel::Every, None, false)
        );
    }

    #[test]
    fn a_direct_message_ignores_a_stored_level_but_keeps_its_mute() {
        let rules = EffectiveRules::new(decode("1 l=m a=bender q=bender"), Level::Every);

        assert_eq!(
            rules.conversation(&direct("Bender")),
            notify(NotifyLevel::Mentions, None, true)
        );
    }
}

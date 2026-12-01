use std::collections::BTreeMap;

use weblounge_notify_rules::{Conversation, ConversationRule, FoldedName, Level, Rules};

use super::{ConversationNotify, NotifyConversation, NotifyLevel};
use crate::{name_key::NameKey, read_model::NotifyPolicy};

/// A network's shown rules and the level that applies while they choose none.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct EffectiveRules {
    rules: Rules,
    default: Level,
}

impl EffectiveRules {
    /// What counts follow until a network's rules load: no exceptions under Mentions & DMs,
    /// which is what stock Ergo pushes.
    pub(crate) const UNKNOWN: Self = Self::new(
        Rules {
            level: None,
            conversations: BTreeMap::new(),
        },
        Level::Mentions,
    );

    pub(crate) const fn new(rules: Rules, default: Level) -> Self {
        Self { rules, default }
    }

    /// Runs `count` with how the conversation's unread messages notify; `None` for a name the
    /// rules can't hold.
    pub(crate) fn with_policy<T>(
        &self,
        key: &NameKey,
        count: impl FnOnce(NotifyPolicy<'_>) -> T,
    ) -> Option<T> {
        let name = FoldedName::new(match key {
            NameKey::Channel(channel) => channel.key(),
            NameKey::Direct(nick) => nick.key(),
        })
        .ok()?;
        let conversation = match key {
            NameKey::Channel(_) => Conversation::Channel(&name),
            NameKey::Direct(_) => Conversation::Direct(&name),
        };
        Some(count(NotifyPolicy::new(
            &self.rules,
            self.default,
            conversation,
        )))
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
        let network = self.network_level();
        ConversationNotify {
            conversation: NotifyConversation::from(key),
            effective: NotifyLevel::from(set.unwrap_or(network)),
            set: set.map(NotifyLevel::from),
            network: NotifyLevel::from(network),
            muted: rule.is_some_and(ConversationRule::muted),
        }
    }
}

#[cfg(test)]
mod tests {
    use weblounge_notify_rules::{Level, decode};

    use super::EffectiveRules;
    use crate::name_key::NameKey;
    use crate::notify::{ConversationNotify, NotifyConversation, NotifyLevel};

    const CASEMAPPING: papo::Casemapping = papo::Casemapping::Rfc1459;

    fn channel(name: &str) -> NameKey {
        NameKey::Channel(papo_testing::channel(CASEMAPPING, name))
    }

    fn direct(nick: &str) -> NameKey {
        NameKey::Direct(papo_testing::nick(CASEMAPPING, nick))
    }

    fn channel_name(name: &str) -> NotifyConversation {
        NotifyConversation::Channel { name: name.into() }
    }

    fn notify(
        conversation: NotifyConversation,
        effective: NotifyLevel,
        set: Option<NotifyLevel>,
        network: NotifyLevel,
        muted: bool,
    ) -> ConversationNotify {
        ConversationNotify {
            conversation,
            effective,
            set,
            network,
            muted,
        }
    }

    #[test]
    fn a_channel_follows_its_own_level_then_the_network_then_the_default() {
        let rules = EffectiveRules::new(decode("1 l=n a=#ops q=#random"), Level::Every);

        assert_eq!(
            rules.conversation(&channel("#OPS")),
            notify(
                channel_name("#ops"),
                NotifyLevel::Every,
                Some(NotifyLevel::Every),
                NotifyLevel::Nothing,
                false
            )
        );
        assert_eq!(
            rules.conversation(&channel("#random")),
            notify(
                channel_name("#random"),
                NotifyLevel::Nothing,
                None,
                NotifyLevel::Nothing,
                true
            )
        );
        assert_eq!(
            EffectiveRules::new(decode(""), Level::Every).conversation(&channel("#lobby")),
            notify(
                channel_name("#lobby"),
                NotifyLevel::Every,
                None,
                NotifyLevel::Every,
                false
            )
        );
    }

    #[test]
    fn a_direct_message_ignores_a_stored_level_but_keeps_its_mute() {
        let rules = EffectiveRules::new(decode("1 l=m a=bender q=bender"), Level::Every);

        assert_eq!(
            rules.conversation(&direct("Bender")),
            notify(
                NotifyConversation::Direct {
                    nick: "bender".into()
                },
                NotifyLevel::Mentions,
                None,
                NotifyLevel::Mentions,
                true
            )
        );
    }
}

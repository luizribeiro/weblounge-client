use super::{
    EffectiveRules, NotifyConversation, NotifyException, NotifyRules, NotifySource, RulesSync,
    Source,
};

/// A network's rules once loaded: where they live and what is stored there.
pub(crate) struct NetworkRules {
    pub(crate) source: Source,
    pub(crate) sync: RulesSync,
    /// The device's copy of the rules is on its way to the server, and goes once stored there.
    pub(crate) uploading_device_copy: bool,
}

impl NetworkRules {
    pub(crate) const fn new(source: Source, stored: String) -> Self {
        Self {
            source,
            sync: RulesSync::new(stored),
            uploading_device_copy: false,
        }
    }

    pub(crate) fn effective(&self) -> EffectiveRules {
        EffectiveRules::new(self.sync.rules(), self.source.default_level())
    }

    /// A direct message's only exception is mute, so one with just a stored level isn't listed.
    pub(crate) fn view(&self, is_channel: impl Fn(&str) -> bool) -> NotifyRules {
        let rules = self.sync.rules();
        let (channels, directs): (Vec<_>, Vec<_>) = rules
            .conversations
            .iter()
            .map(|(name, rule)| (name.as_str(), rule))
            .partition(|(name, _)| is_channel(name));
        let channels = channels.into_iter().map(|(name, rule)| NotifyException {
            conversation: NotifyConversation::Channel { name: name.into() },
            level: rule.level().map(Into::into),
            muted: rule.muted(),
        });
        let directs = directs
            .into_iter()
            .filter(|(_, rule)| rule.muted())
            .map(|(nick, _)| NotifyException {
                conversation: NotifyConversation::Direct { nick: nick.into() },
                level: None,
                muted: true,
            });
        NotifyRules {
            source: match self.source {
                Source::Server { .. } => NotifySource::Server,
                Source::Device => NotifySource::Device,
            },
            default: self.source.default_level().into(),
            level: rules.level.map(Into::into),
            save: self.sync.save_state(),
            exceptions: channels.chain(directs).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use weblounge_notify_rules::Level;

    use super::NetworkRules;
    use crate::notify::{
        NotifyConversation, NotifyException, NotifyLevel, NotifyRules, NotifySaveState,
        NotifySource, Source,
    };

    fn exception(conversation: NotifyConversation, level: Option<NotifyLevel>) -> NotifyException {
        NotifyException {
            conversation,
            level,
            muted: level.is_none(),
        }
    }

    #[test]
    fn the_view_lists_channels_then_muted_direct_messages() {
        let rules = NetworkRules::new(
            Source::Server {
                default: Level::Every,
            },
            "1 l=m a=bender n=#ops q=alice,#random".into(),
        );

        assert_eq!(
            rules.view(|name| name.starts_with('#')),
            NotifyRules {
                source: NotifySource::Server,
                default: NotifyLevel::Every,
                level: Some(NotifyLevel::Mentions),
                save: NotifySaveState::Saved,
                exceptions: vec![
                    exception(
                        NotifyConversation::Channel {
                            name: "#ops".into()
                        },
                        Some(NotifyLevel::Nothing)
                    ),
                    exception(
                        NotifyConversation::Channel {
                            name: "#random".into()
                        },
                        None
                    ),
                    exception(
                        NotifyConversation::Direct {
                            nick: "alice".into()
                        },
                        None
                    ),
                ],
            }
        );
    }

    #[test]
    fn device_rules_default_to_mentions_with_no_level_chosen() {
        let view = NetworkRules::new(Source::Device, String::new()).view(|_| false);

        assert_eq!(
            (view.source, view.default, view.level),
            (NotifySource::Device, NotifyLevel::Mentions, None)
        );
        assert!(view.exceptions.is_empty());
    }
}

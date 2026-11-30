use serde::Deserialize;
use weblounge_notify_rules::{Conversation, FoldedName, Level, Rules, decode};

use super::{
    AppBadgeConversation, ConversationBadge, Divider, NotifyPolicy, ReadFacts, ServerTimeMs,
    app_badge_count, conversation_badge, divider, mention_count, notifying_count,
    should_close_notification, tab_count, unread_count,
};
use crate::notify::NotifyLevel;

const GOLDEN_FIXTURES: &str = include_str!("../../../../fixtures/read-state/read-model.json");

#[derive(Debug, Deserialize)]
struct FixtureFile {
    version: u8,
    cases: Vec<FixtureCase>,
}

#[derive(Debug, Deserialize)]
struct FixtureCase {
    name: String,
    conversation: FixtureConversation,
    facts: ReadFacts,
    divider_mark: Option<ServerTimeMs>,
    notification_checks: Vec<NotificationCheck>,
    expected: ExpectedProjection,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum FixtureKind {
    Channel,
    Direct,
}

/// A conversation named `#c` or `peer`, and its network's rules as the key stores them.
#[derive(Debug, Deserialize)]
struct FixtureConversation {
    kind: FixtureKind,
    rules: String,
    default: NotifyLevel,
}

#[derive(Debug, Deserialize)]
struct NotificationCheck {
    same_conversation: bool,
    time: ServerTimeMs,
    close: bool,
}

#[derive(Debug, Deserialize, Eq, PartialEq)]
struct ExpectedProjection {
    unread: usize,
    mentions: usize,
    notifying: usize,
    tab: usize,
    divider: Option<Divider>,
    badge: Option<ConversationBadge>,
    app_badge: usize,
}

fn policy<'a>(
    conversation: &FixtureConversation,
    rules: &'a Rules,
    name: &'a FoldedName,
) -> NotifyPolicy<'a> {
    let named = match conversation.kind {
        FixtureKind::Channel => Conversation::Channel(name),
        FixtureKind::Direct => Conversation::Direct(name),
    };
    NotifyPolicy::new(rules, Level::from(conversation.default), named)
}

#[test]
fn shared_json_fixtures_match_every_projection() {
    let fixtures: FixtureFile = serde_json::from_str(GOLDEN_FIXTURES).expect("valid fixtures");
    assert_eq!(fixtures.version, 2);

    for case in fixtures.cases {
        let rules = decode(&case.conversation.rules);
        let name = FoldedName::new(match case.conversation.kind {
            FixtureKind::Channel => "#c",
            FixtureKind::Direct => "peer",
        })
        .expect("valid name");
        let policy = policy(&case.conversation, &rules, &name);
        let actual = ExpectedProjection {
            unread: unread_count(&case.facts),
            mentions: mention_count(&case.facts, policy),
            notifying: notifying_count(&case.facts, policy),
            tab: tab_count(&case.facts, policy),
            divider: divider(&case.facts, case.divider_mark),
            badge: conversation_badge(&case.facts, policy),
            app_badge: app_badge_count([AppBadgeConversation {
                facts: &case.facts,
                policy,
            }]),
        };
        assert_eq!(actual, case.expected, "fixture {}", case.name);

        for check in case.notification_checks {
            let notification_conversation = if check.same_conversation {
                "network/conversation"
            } else {
                "network/other"
            };
            assert_eq!(
                should_close_notification(
                    &notification_conversation,
                    check.time,
                    &"network/conversation",
                    case.facts.mark(),
                ),
                check.close,
                "notification check in fixture {}",
                case.name,
            );
        }
    }
}

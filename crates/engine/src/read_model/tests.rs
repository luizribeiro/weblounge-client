use weblounge_notify_rules::{Conversation, FoldedName, Level, Rules, decode};

use super::{
    AppBadgeConversation, BadgeCount, BadgeKind, ConversationBadge, Divider, MAX_STUBS,
    MessageStub, NotifyPolicy, ReadFacts, ServerTimeMs, SetOnceMerge, app_badge_count,
    conversation_badge, divider, mention_count, merge_max, merge_set_once, notifying_count, quiet,
    should_close_notification, tab_count, unread_count,
};

/// A network's rules, as the key stores them, for a conversation named `#c` or `peer`.
pub(super) struct TestRules {
    rules: Rules,
    name: FoldedName,
    direct: bool,
}

impl TestRules {
    pub(super) fn channel(rules: &str) -> Self {
        Self::new(rules, "#c", false)
    }

    pub(super) fn direct(rules: &str) -> Self {
        Self::new(rules, "peer", true)
    }

    fn new(rules: &str, name: &str, direct: bool) -> Self {
        Self {
            rules: decode(rules),
            name: FoldedName::new(name).expect("valid name"),
            direct,
        }
    }

    pub(super) fn policy(&self) -> NotifyPolicy<'_> {
        let conversation = if self.direct {
            Conversation::Direct(&self.name)
        } else {
            Conversation::Channel(&self.name)
        };
        NotifyPolicy::new(&self.rules, Level::Mentions, conversation)
    }
}

fn stub(msgid: impl Into<String>, time: i64, mention: bool) -> MessageStub {
    MessageStub {
        msgid: msgid.into(),
        time: ServerTimeMs::new(time),
        provisional_time: None,
        mention,
    }
}

fn reconciled_stub(msgid: &str, provisional: i64, authoritative: i64) -> MessageStub {
    MessageStub {
        provisional_time: Some(ServerTimeMs::new(provisional)),
        ..stub(msgid, authoritative, false)
    }
}

#[test]
fn maximum_merge_never_moves_backwards() {
    let mut value = Some(ServerTimeMs::new(20));

    merge_max(&mut value, Some(ServerTimeMs::new(10)));
    merge_max(&mut value, Some(ServerTimeMs::new(30)));

    assert_eq!(value, Some(ServerTimeMs::new(30)));
}

#[test]
fn stub_union_is_order_independent_and_keeps_monotonic_fields() {
    let push = stub("message-1", 100, true);
    let history = stub("message-1", 101, false);
    let mut push_first = ReadFacts::default();
    let mut history_first = ReadFacts::default();

    push_first.merge_stub(push.clone());
    push_first.merge_stub(history.clone());
    history_first.merge_stub(history);
    history_first.merge_stub(push);

    assert_eq!(push_first, history_first);
    assert_eq!(push_first.stubs(), [stub("message-1", 101, true)]);
}

#[test]
fn authoritative_stub_replaces_provisional_time_and_mention() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("message-1", 101, true));

    facts.replace_stub(stub("message-1", 100, false));

    assert_eq!(facts.stubs(), [stub("message-1", 100, false)]);
}

#[test]
fn late_mark_carries_through_a_reconciled_push() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(reconciled_stub("message-1", 1, 3));

    facts.merge_mark(ServerTimeMs::new(1));

    assert_eq!(facts.mark(), Some(ServerTimeMs::new(3)));
    assert_eq!(unread_count(&facts), 0);
}

#[test]
fn carry_is_bounded_and_never_chains_past_the_raw_mark() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(reconciled_stub("covered", 1_000, 1_900));
    facts.merge_stub(reconciled_stub("after-raw", 1_500, 2_400));
    facts.merge_stub(reconciled_stub("too-far", 1_000, 2_001));

    facts.merge_mark(ServerTimeMs::new(1_000));

    assert_eq!(facts.raw_mark(), Some(ServerTimeMs::new(1_000)));
    assert_eq!(facts.mark(), Some(ServerTimeMs::new(1_900)));
    assert_eq!(
        facts.stubs(),
        [
            reconciled_stub("too-far", 1_000, 2_001),
            reconciled_stub("after-raw", 1_500, 2_400),
        ]
    );

    let mut restored = ReadFacts::default();
    restored.merge_snapshot_marks(facts.raw_mark(), facts.mark());
    restored.merge_stub(reconciled_stub("after-raw", 1_500, 2_400));
    assert_eq!(restored.mark(), Some(ServerTimeMs::new(1_900)));

    facts.merge_mark(ServerTimeMs::new(1_500));
    assert_eq!(facts.mark(), Some(ServerTimeMs::new(2_400)));
}

#[test]
fn mark_prunes_covered_stubs_inclusively() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("before", 9, false));
    facts.merge_stub(stub("tie", 10, false));
    facts.merge_stub(stub("after", 11, false));

    facts.merge_mark(ServerTimeMs::new(10));

    assert_eq!(facts.stubs(), [stub("after", 11, false)]);
}

#[test]
fn cap_keeps_the_newest_stubs_and_records_the_gap() {
    let mut facts = ReadFacts::default();
    for time in 0..=MAX_STUBS {
        let time = i64::try_from(time).expect("stub cap fits i64");
        facts.merge_stub(stub(format!("message-{time}"), time, false));
    }

    assert_eq!(facts.stubs().len(), MAX_STUBS);
    assert_eq!(facts.stubs()[0].time, ServerTimeMs::new(1));
    assert_eq!(facts.gap_until(), Some(ServerTimeMs::new(1)));
}

#[test]
fn mark_clears_a_gap_once_it_covers_the_unknown_region() {
    let mut facts = ReadFacts::default();
    facts.merge_gap_until(ServerTimeMs::new(20));

    facts.merge_mark(ServerTimeMs::new(19));
    assert_eq!(facts.gap_until(), Some(ServerTimeMs::new(20)));

    facts.merge_mark(ServerTimeMs::new(20));
    assert_eq!(facts.gap_until(), None);
}

#[test]
fn fact_snapshots_merge_commutatively() {
    let mut left = ReadFacts::default();
    left.merge_mark(ServerTimeMs::new(10));
    left.merge_pending(ServerTimeMs::new(12));
    left.merge_stub(stub("later", 14, false));
    let mut right = ReadFacts::default();
    right.merge_mark(ServerTimeMs::new(11));
    right.merge_gap_until(ServerTimeMs::new(20));
    right.merge_stub(stub("mention", 13, true));

    let mut left_then_right = left.clone();
    left_then_right.merge(right.clone());
    right.merge(left);

    assert_eq!(left_then_right, right);
}

#[test]
fn server_acknowledgement_clears_only_covered_pending_reads() {
    let mut facts = ReadFacts::default();
    facts.merge_pending(ServerTimeMs::new(20));

    facts.acknowledge(ServerTimeMs::new(19));
    assert_eq!(facts.pending(), Some(ServerTimeMs::new(20)));

    facts.acknowledge(ServerTimeMs::new(20));
    assert_eq!(facts.pending(), None);
}

#[test]
fn set_once_accepts_retries_and_rejects_conflicts() {
    let mut value = None;

    assert_eq!(merge_set_once(&mut value, "seed"), SetOnceMerge::Set);
    assert_eq!(merge_set_once(&mut value, "seed"), SetOnceMerge::Unchanged);
    assert_eq!(merge_set_once(&mut value, "other"), SetOnceMerge::Conflict);
    assert_eq!(value, Some("seed"));
}

#[test]
fn count_is_the_number_of_known_peer_messages_strictly_after_the_mark() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("tie", 10, true));
    facts.merge_stub(stub("plain", 11, false));
    facts.merge_stub(stub("mention", 12, true));
    facts.merge_mark(ServerTimeMs::new(10));

    assert_eq!(unread_count(&facts), 2);
}

#[test]
fn mention_count_obeys_the_mark_and_counts_while_muted_but_not_on_nothing() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("read", 9, true));
    facts.merge_stub(stub("plain", 11, false));
    facts.merge_stub(stub("mention", 12, true));
    facts.merge_mark(ServerTimeMs::new(10));

    assert_eq!(mention_count(&facts, TestRules::channel("").policy()), 1);
    assert_eq!(
        mention_count(&facts, TestRules::channel("1 q=#c").policy()),
        1
    );
    assert_eq!(
        mention_count(&facts, TestRules::channel("1 n=#c").policy()),
        0
    );
}

#[test]
fn notifying_and_tab_counts_follow_their_own_rules() {
    let mut channel = ReadFacts::default();
    channel.merge_stub(stub("plain", 11, false));
    channel.merge_stub(stub("mention", 12, true));
    let counts = |rules: &str| {
        let rules = TestRules::channel(rules);
        (
            notifying_count(&channel, rules.policy()),
            tab_count(&channel, rules.policy()),
        )
    };

    assert_eq!(counts(""), (1, 1));
    assert_eq!(counts("1 a=#c"), (2, 1));
    assert_eq!(counts("1 a=#c q=#c"), (1, 0));
    assert_eq!(counts("1 n=#c"), (0, 1));
    assert_eq!(counts("1 l=n a=#c"), (2, 1));
}

#[test]
fn divider_uses_the_frozen_mark_and_gap() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("first", 11, false));
    facts.merge_stub(stub("second", 12, false));

    assert_eq!(
        divider(&facts, Some(ServerTimeMs::new(10))),
        Some(Divider::Before {
            msgid: "first".into()
        })
    );
    assert_eq!(divider(&facts, None), None);

    facts.merge_gap_until(ServerTimeMs::new(11));
    assert_eq!(
        divider(&facts, Some(ServerTimeMs::new(10))),
        Some(Divider::AtTop)
    );
}

#[test]
fn conversation_badge_projects_exact_capped_and_mention_states() {
    let mut exact = ReadFacts::default();
    exact.merge_stub(stub("mention", 11, true));
    let mut chatter = ReadFacts::default();
    chatter.merge_stub(stub("chatter", 11, false));
    let kind = |facts: &ReadFacts, rules: TestRules| {
        conversation_badge(facts, rules.policy()).map(|badge| badge.kind)
    };
    assert_eq!(
        conversation_badge(&exact, TestRules::channel("").policy()),
        Some(ConversationBadge {
            count: BadgeCount::Exact(1),
            kind: BadgeKind::Mention,
        })
    );
    assert_eq!(
        kind(&exact, TestRules::channel("1 q=#c")),
        Some(BadgeKind::Mention)
    );
    assert_eq!(
        kind(&exact, TestRules::channel("1 n=#c q=#c")),
        Some(BadgeKind::Quiet)
    );
    assert_eq!(
        kind(&chatter, TestRules::channel("1 q=#c")),
        Some(BadgeKind::Quiet)
    );
    assert_eq!(
        kind(&exact, TestRules::direct("1 q=peer")),
        Some(BadgeKind::Quiet)
    );

    let mut capped = ReadFacts::default();
    capped.merge_gap_until(ServerTimeMs::new(20));
    assert_eq!(
        conversation_badge(&capped, TestRules::channel("").policy()),
        Some(ConversationBadge {
            count: BadgeCount::MoreThan99,
            kind: BadgeKind::Unread,
        })
    );
}

#[test]
fn only_a_muted_count_without_a_notifying_mention_is_quiet() {
    let muted = TestRules::channel("1 q=#c");

    assert!(quiet(muted.policy(), 3, 0));
    assert!(!quiet(muted.policy(), 3, 1));
    assert!(!quiet(muted.policy(), 0, 0));
    assert!(!quiet(TestRules::channel("").policy(), 3, 0));
}

#[test]
fn app_badge_sums_what_would_notify() {
    let mut direct = ReadFacts::default();
    direct.merge_stub(stub("dm-1", 11, true));
    direct.merge_stub(stub("dm-2", 12, true));
    let mut channel = ReadFacts::default();
    channel.merge_stub(stub("plain", 13, false));
    channel.merge_stub(stub("highlight", 14, true));

    let badge = |direct_rules: &TestRules, channel_rules: &TestRules| {
        app_badge_count([
            AppBadgeConversation {
                facts: &direct,
                policy: direct_rules.policy(),
            },
            AppBadgeConversation {
                facts: &channel,
                policy: channel_rules.policy(),
            },
        ])
    };

    assert_eq!(badge(&TestRules::direct(""), &TestRules::channel("")), 3);
    assert_eq!(
        badge(
            &TestRules::direct("1 q=peer"),
            &TestRules::channel("1 a=#c")
        ),
        2
    );
    assert_eq!(
        badge(&TestRules::direct("1 l=n"), &TestRules::channel("1 l=n")),
        0
    );
}

#[test]
fn notification_close_is_conversation_scoped_and_inclusive() {
    let conversation = "network/#room";

    assert!(should_close_notification(
        &conversation,
        ServerTimeMs::new(10),
        &conversation,
        Some(ServerTimeMs::new(10))
    ));
    assert!(!should_close_notification(
        &"network/other",
        ServerTimeMs::new(10),
        &conversation,
        Some(ServerTimeMs::new(20))
    ));
    assert!(!should_close_notification(
        &conversation,
        ServerTimeMs::new(11),
        &conversation,
        Some(ServerTimeMs::new(10))
    ));
}

#[test]
fn a_redacted_stub_stops_counting_and_stale_merges_cannot_restore_it() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("kept", 100, false));
    facts.merge_stub(stub("deleted", 110, true));
    let stale = facts.clone();

    assert!(facts.redact_stub("deleted"));

    let rules = TestRules::channel("");
    assert_eq!(
        (unread_count(&facts), mention_count(&facts, rules.policy())),
        (1, 0)
    );
    let mut later = facts.clone();
    later.merge(stale.clone());
    let mut earlier = stale;
    earlier.merge(facts.clone());
    for merged in [later, earlier] {
        assert_eq!(merged.stubs(), facts.stubs());
        assert_eq!(merged.redacted(), facts.redacted());
    }
    let mut replayed = facts.clone();
    replayed.merge_stub(stub("deleted", 110, true));
    assert_eq!(unread_count(&replayed), 1);
}

#[test]
fn redacting_an_unknown_stub_changes_nothing() {
    let mut facts = ReadFacts::default();
    facts.merge_stub(stub("kept", 100, false));

    assert!(!facts.redact_stub("never-seen"));

    assert!(facts.redacted().is_empty());
    assert_eq!(unread_count(&facts), 1);
}

#[test]
fn reading_past_a_tombstone_prunes_it_and_the_list_stays_bounded() {
    let mut facts = ReadFacts::default();
    for index in 0..=MAX_STUBS {
        let msgid = format!("deleted-{index}");
        let time = 1_000 + i64::try_from(index).expect("small index");
        facts.merge_stub(stub(&msgid, time, false));
        facts.redact_stub(&msgid);
    }
    assert_eq!(facts.redacted().len(), MAX_STUBS);
    assert_eq!(facts.redacted()[0].msgid, "deleted-1");

    facts.merge_mark(ServerTimeMs::new(1_050));

    assert!(
        facts
            .redacted()
            .iter()
            .all(|tombstone| tombstone.time > ServerTimeMs::new(1_050))
    );
}

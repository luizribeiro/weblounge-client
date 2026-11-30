//! Order-independent read-state facts and projections.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use weblounge_notify_rules::{
    Conversation, ConversationRule, Level, LineFacts, Outcome, Rules, decide,
};

/// The maximum number of known unread message facts retained per conversation.
pub const MAX_STUBS: usize = 100;

/// A server timestamp represented without sub-millisecond precision loss.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(transparent)]
pub struct ServerTimeMs(i64);

impl ServerTimeMs {
    /// Creates a timestamp from its millisecond value.
    #[must_use]
    pub const fn new(value: i64) -> Self {
        Self(value)
    }

    /// Returns the represented millisecond value.
    #[must_use]
    pub const fn value(self) -> i64 {
        self.0
    }

    fn next(self) -> Self {
        Self(self.0.saturating_add(1))
    }
}

/// The peer-message metadata needed to derive unread state.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct MessageStub {
    /// The server message identifier used for deduplication.
    pub msgid: String,
    /// The greatest observed server time for this message.
    pub time: ServerTimeMs,
    /// The provisional push time replaced by the authoritative time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provisional_time: Option<ServerTimeMs>,
    /// Whether this message contributes mention severity.
    pub mention: bool,
}

/// A peer message deleted while unread, so that no merge can count it again.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct StubTombstone {
    /// The deleted message's server identifier.
    pub msgid: String,
    /// The deleted message's time, which prunes the tombstone once read past.
    pub time: ServerTimeMs,
}

/// Persistable, order-independent facts for one conversation.
#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct ReadFacts {
    mark: Option<ServerTimeMs>,
    raw_mark: Option<ServerTimeMs>,
    pending: Option<ServerTimeMs>,
    stubs: Vec<MessageStub>,
    gap_until: Option<ServerTimeMs>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    redacted: Vec<StubTombstone>,
}

impl ReadFacts {
    /// Returns the greatest known read mark.
    #[must_use]
    pub const fn mark(&self) -> Option<ServerTimeMs> {
        self.mark
    }

    /// Returns the greatest real read before reconciliation carry.
    #[must_use]
    pub const fn raw_mark(&self) -> Option<ServerTimeMs> {
        self.raw_mark
    }

    /// Returns the greatest local read awaiting server acknowledgement.
    #[must_use]
    pub const fn pending(&self) -> Option<ServerTimeMs> {
        self.pending
    }

    /// Returns peer-message facts in server-time and msgid order.
    #[must_use]
    pub fn stubs(&self) -> &[MessageStub] {
        &self.stubs
    }

    /// Returns the deleted peer messages that must not count again.
    #[must_use]
    pub fn redacted(&self) -> &[StubTombstone] {
        &self.redacted
    }

    /// Stops counting a deleted peer message, now and after any later merge.
    ///
    /// Returns whether a known unread fact was removed.
    pub fn redact_stub(&mut self, msgid: &str) -> bool {
        let Some(stub) = self.stubs.iter().find(|stub| stub.msgid == msgid) else {
            return false;
        };
        let tombstone = StubTombstone {
            msgid: stub.msgid.clone(),
            time: stub.time,
        };
        self.merge_redacted([tombstone]);
        true
    }

    /// Unions tombstones of deleted peer messages into this conversation.
    pub fn merge_redacted(&mut self, tombstones: impl IntoIterator<Item = StubTombstone>) {
        self.redacted = union_tombstones(self.redacted.drain(..).chain(tombstones));
        self.normalize_stubs();
    }

    /// Returns the upper edge of a known incomplete unread region.
    #[must_use]
    pub const fn gap_until(&self) -> Option<ServerTimeMs> {
        self.gap_until
    }

    /// Raises the read mark and removes peer-message facts it covers.
    pub fn merge_mark(&mut self, mark: ServerTimeMs) {
        merge_max(&mut self.raw_mark, Some(mark));
        merge_max(&mut self.mark, Some(mark));
        self.normalize_stubs();
    }

    /// Restores raw and effective marks from a persisted snapshot.
    pub fn merge_snapshot_marks(
        &mut self,
        raw_mark: Option<ServerTimeMs>,
        mark: Option<ServerTimeMs>,
    ) {
        merge_max(&mut self.raw_mark, raw_mark.or(mark));
        merge_max(&mut self.mark, mark.or(raw_mark));
        self.normalize_stubs();
    }

    /// Raises the greatest local read awaiting server acknowledgement.
    pub fn merge_pending(&mut self, pending: ServerTimeMs) {
        merge_max(&mut self.pending, Some(pending));
    }

    /// Drops a local advance when the network cannot acknowledge read markers.
    pub fn clear_pending(&mut self) {
        self.pending = None;
    }

    /// Clears a pending advance covered by a server acknowledgement.
    pub fn acknowledge(&mut self, acknowledged: ServerTimeMs) {
        self.merge_mark(acknowledged);
        if self.pending.is_some_and(|pending| pending <= acknowledged) {
            self.pending = None;
        }
    }

    /// Raises the upper edge of a known incomplete unread region.
    pub fn merge_gap_until(&mut self, gap_until: ServerTimeMs) {
        merge_max(&mut self.gap_until, Some(gap_until));
        self.normalize_gap();
    }

    /// Unions one peer-message fact into this conversation by msgid.
    pub fn merge_stub(&mut self, stub: MessageStub) {
        self.stubs = union_stubs(self.stubs.drain(..).chain([stub]));
        self.normalize_stubs();
    }

    /// Replaces a provisional peer-message fact with its authoritative copy.
    pub fn replace_stub(&mut self, mut stub: MessageStub) {
        if let Some(known) = self.stubs.iter().find(|known| known.msgid == stub.msgid) {
            merge_max(&mut stub.provisional_time, known.provisional_time);
        }
        self.stubs.retain(|known| known.msgid != stub.msgid);
        self.stubs.push(stub);
        self.stubs.sort_unstable_by(|left, right| {
            left.time
                .cmp(&right.time)
                .then_with(|| left.msgid.cmp(&right.msgid))
        });
        self.normalize_stubs();
    }

    /// Merges another snapshot of the same conversation into this one.
    pub fn merge(&mut self, other: Self) {
        merge_max(&mut self.raw_mark, other.raw_mark.or(other.mark));
        merge_max(&mut self.mark, other.mark);
        merge_max(&mut self.pending, other.pending);
        merge_max(&mut self.gap_until, other.gap_until);
        self.stubs = union_stubs(self.stubs.drain(..).chain(other.stubs));
        self.redacted = union_tombstones(self.redacted.drain(..).chain(other.redacted));
        self.normalize_stubs();
    }

    fn normalize_stubs(&mut self) {
        self.merge_reconciled_mark();
        if let Some(mark) = self.mark {
            self.stubs.retain(|stub| stub.time > mark);
            self.redacted.retain(|tombstone| tombstone.time > mark);
        }
        let redacted = &self.redacted;
        self.stubs.retain(|stub| {
            !redacted
                .iter()
                .any(|tombstone| tombstone.msgid == stub.msgid)
        });
        let excess = self.redacted.len().saturating_sub(MAX_STUBS);
        self.redacted.drain(..excess);
        self.normalize_gap();
        if self.stubs.len() <= MAX_STUBS {
            return;
        }

        let evicted = self.stubs.len() - MAX_STUBS;
        let gap_until = self.stubs[evicted - 1].time.next();
        self.stubs.drain(..evicted);
        self.merge_gap_until(gap_until);
    }

    fn merge_reconciled_mark(&mut self) {
        let Some(raw_mark) = self.raw_mark else {
            return;
        };
        let carried = self
            .stubs
            .iter()
            .filter_map(|stub| {
                let provisional = stub.provisional_time?;
                (provisional <= raw_mark
                    && stub.time > raw_mark
                    && stub.time.value().saturating_sub(provisional.value()) <= 1_000)
                    .then_some(stub.time)
            })
            .max();
        merge_max(&mut self.mark, carried);
    }

    fn normalize_gap(&mut self) {
        if self
            .mark
            .zip(self.gap_until)
            .is_some_and(|(mark, gap_until)| mark >= gap_until)
        {
            self.gap_until = None;
        }
    }
}

/// Merges an optional ordered fact by retaining its greatest value.
pub fn merge_max<T: Ord>(current: &mut Option<T>, incoming: Option<T>) {
    if incoming.as_ref() > current.as_ref() {
        *current = incoming;
    }
}

/// The result of applying a value that may be established only once.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SetOnceMerge {
    /// The empty slot accepted the value.
    Set,
    /// The slot already held the same value.
    Unchanged,
    /// The slot held a different value and was not modified.
    Conflict,
}

/// Sets an empty slot, accepts an identical retry, and rejects a conflicting value.
pub fn merge_set_once<T: Eq>(current: &mut Option<T>, incoming: T) -> SetOnceMerge {
    match current {
        None => {
            *current = Some(incoming);
            SetOnceMerge::Set
        }
        Some(existing) if *existing == incoming => SetOnceMerge::Unchanged,
        Some(_) => SetOnceMerge::Conflict,
    }
}

fn union_stubs(stubs: impl IntoIterator<Item = MessageStub>) -> Vec<MessageStub> {
    let mut by_msgid = BTreeMap::<String, MessageStub>::new();
    for stub in stubs {
        by_msgid
            .entry(stub.msgid.clone())
            .and_modify(|known| {
                known.time = known.time.max(stub.time);
                known.mention |= stub.mention;
                merge_max(&mut known.provisional_time, stub.provisional_time);
            })
            .or_insert(stub);
    }

    let mut stubs: Vec<_> = by_msgid.into_values().collect();
    stubs.sort_unstable_by(|left, right| {
        left.time
            .cmp(&right.time)
            .then_with(|| left.msgid.cmp(&right.msgid))
    });
    stubs
}

fn union_tombstones(tombstones: impl IntoIterator<Item = StubTombstone>) -> Vec<StubTombstone> {
    let mut by_msgid = BTreeMap::<String, ServerTimeMs>::new();
    for tombstone in tombstones {
        let time = by_msgid.entry(tombstone.msgid).or_insert(tombstone.time);
        *time = (*time).max(tombstone.time);
    }
    let mut tombstones: Vec<_> = by_msgid
        .into_iter()
        .map(|(msgid, time)| StubTombstone { msgid, time })
        .collect();
    tombstones.sort_unstable_by(|left, right| {
        left.time
            .cmp(&right.time)
            .then_with(|| left.msgid.cmp(&right.msgid))
    });
    tombstones
}

/// The projected severity of an in-app conversation badge.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum BadgeKind {
    /// Known unread messages without a projected mention.
    Unread,
    /// At least one known unread message is a projected mention.
    Mention,
    /// The conversation is muted and no unread mention notifies.
    Quiet,
}

/// The visible count on an in-app conversation badge.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum BadgeCount {
    /// An exact known unread count.
    Exact(usize),
    /// The unread region is incomplete or has more than 99 known messages.
    #[serde(rename = "more_than_99")]
    MoreThan99,
}

/// An in-app conversation badge derived from read facts.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct ConversationBadge {
    /// The count text to display.
    pub count: BadgeCount,
    /// The badge's visual and accessible severity.
    pub kind: BadgeKind,
}

/// The rules that decide how one conversation's unread messages notify (design 41).
#[derive(Clone, Copy, Debug)]
pub struct NotifyPolicy<'a> {
    rules: &'a Rules,
    default: Level,
    conversation: Conversation<'a>,
}

impl<'a> NotifyPolicy<'a> {
    /// The network's rules and default level, applied to one conversation.
    #[must_use]
    pub const fn new(rules: &'a Rules, default: Level, conversation: Conversation<'a>) -> Self {
        Self {
            rules,
            default,
            conversation,
        }
    }

    /// How a peer's message notifies; `mention` is the stub's fact, true for every direct
    /// message.
    #[must_use]
    pub fn outcome(self, mention: bool) -> Outcome {
        let line = LineFacts {
            own: false,
            mentions_self: mention,
        };
        decide(self.rules, self.default, self.conversation, line)
    }

    /// Whether the conversation is muted.
    #[must_use]
    pub fn muted(self) -> bool {
        let (Conversation::Channel(name) | Conversation::Direct(name)) = self.conversation;
        self.rules
            .conversation(name.as_str())
            .is_some_and(ConversationRule::muted)
    }

    fn notifies(self, stub: &MessageStub) -> bool {
        self.outcome(stub.mention) != Outcome::Silent
    }
}

/// A conversation included in the operating-system app-badge projection.
pub struct AppBadgeConversation<'a> {
    /// The conversation's read facts.
    pub facts: &'a ReadFacts,
    /// How its unread messages notify.
    pub policy: NotifyPolicy<'a>,
}

/// The placement of the frozen unread divider.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case", tag = "placement")]
pub enum Divider {
    /// Missing messages may precede the loaded unread stubs.
    AtTop,
    /// The divider belongs immediately before this peer message.
    Before {
        /// The first known peer message after the frozen divider mark.
        msgid: String,
    },
}

fn unread_stubs(facts: &ReadFacts) -> impl Iterator<Item = &MessageStub> {
    facts
        .stubs
        .iter()
        .filter(|stub| facts.mark.is_none_or(|mark| stub.time > mark))
}

/// Counts known peer messages strictly after the conversation's mark.
#[must_use]
pub fn unread_count(facts: &ReadFacts) -> usize {
    unread_stubs(facts).count()
}

/// Counts known unread mentions that notify; a muted channel's still do (design 41 N4).
#[must_use]
pub fn mention_count(facts: &ReadFacts, policy: NotifyPolicy<'_>) -> usize {
    unread_stubs(facts)
        .filter(|stub| stub.mention && policy.notifies(stub))
        .count()
}

/// Counts known unread messages that notify: what the app icon badge counts (design 41 N5).
#[must_use]
pub fn notifying_count(facts: &ReadFacts, policy: NotifyPolicy<'_>) -> usize {
    unread_stubs(facts)
        .filter(|stub| policy.notifies(stub))
        .count()
}

/// Counts unread direct messages or channel mentions, none while muted: what the browser tab
/// counts, whatever the level (design 41 N9).
#[must_use]
pub fn tab_count(facts: &ReadFacts, policy: NotifyPolicy<'_>) -> usize {
    if policy.muted() {
        return 0;
    }
    unread_stubs(facts).filter(|stub| stub.mention).count()
}

/// Returns whether the unread region may contain messages absent from the stub index.
#[must_use]
pub fn has_unread_gap(facts: &ReadFacts) -> bool {
    facts
        .gap_until
        .is_some_and(|gap| facts.mark.is_none_or(|mark| gap > mark))
}

/// Whether the conversation's count is quiet: it is muted and no unread mention notifies.
#[must_use]
pub fn quiet(policy: NotifyPolicy<'_>, unread: usize, mentions: usize) -> bool {
    unread > 0 && mentions == 0 && policy.muted()
}

/// Derives the in-app badge from known peer-message facts.
#[must_use]
pub fn conversation_badge(
    facts: &ReadFacts,
    policy: NotifyPolicy<'_>,
) -> Option<ConversationBadge> {
    let unread = unread_count(facts);
    let has_gap = has_unread_gap(facts);
    if unread == 0 && !has_gap {
        return None;
    }
    let mentions = mention_count(facts, policy);

    Some(ConversationBadge {
        count: if unread > 99 || has_gap {
            BadgeCount::MoreThan99
        } else {
            BadgeCount::Exact(unread)
        },
        kind: if quiet(policy, unread.max(usize::from(has_gap)), mentions) {
            BadgeKind::Quiet
        } else if mentions > 0 {
            BadgeKind::Mention
        } else {
            BadgeKind::Unread
        },
    })
}

/// Derives the frozen unread divider from an explicit pane mark.
#[must_use]
pub fn divider(facts: &ReadFacts, divider_mark: Option<ServerTimeMs>) -> Option<Divider> {
    let mark = divider_mark?;
    if facts.gap_until.is_some_and(|gap| gap > mark) {
        return Some(Divider::AtTop);
    }

    facts
        .stubs
        .iter()
        .find(|stub| stub.time > mark)
        .map(|stub| Divider::Before {
            msgid: stub.msgid.clone(),
        })
}

/// Sums the unread messages that notify for the operating-system badge (design 41 N5).
#[must_use]
pub fn app_badge_count<'a>(
    conversations: impl IntoIterator<Item = AppBadgeConversation<'a>>,
) -> usize {
    conversations.into_iter().fold(0, |total, conversation| {
        total.saturating_add(notifying_count(conversation.facts, conversation.policy))
    })
}

/// Returns whether a conversation mark covers an operating-system notification.
#[must_use]
pub fn should_close_notification<K: Eq>(
    notification_conversation: &K,
    notification_time: ServerTimeMs,
    conversation: &K,
    mark: Option<ServerTimeMs>,
) -> bool {
    notification_conversation == conversation && mark.is_some_and(|mark| notification_time <= mark)
}

#[cfg(test)]
mod golden_tests;
#[cfg(test)]
mod property_tests;
#[cfg(test)]
mod tests;

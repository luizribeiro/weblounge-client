//! What the open panel asks the server, and when (design 42 "Server load budget").

use std::time::{Duration, SystemTime};

use crate::{
    open_panel::{ListedChannel, Person},
    paused_lookups::PausedLookups,
};

pub(crate) const LIST_FRESH_FOR: Duration = Duration::from_mins(5);
const MIN_SEARCHED_TERM: usize = 3;

/// The server's answers to the open panel, and the lookups in flight, for one connection.
#[derive(Debug, Default)]
pub(crate) struct OpenLookups {
    pub(crate) list: ChannelList,
    /// Typed nicks the server confirmed (`Some`) or denied, keyed by folded nick.
    pub(crate) nicks: PausedLookups<Option<Person>>,
    /// Channels matching a typed term, keyed by `LIST` mask, on networks too big to list whole.
    pub(crate) channel_searches: PausedLookups<Vec<ListedChannel>>,
}

/// How a full `LIST` ended.
pub(crate) enum ListOutcome {
    Listed(Vec<ListedChannel>),
    /// More channels than papo keeps.
    TooLarge,
    Failed,
}

/// The network's whole channel list, asked for at most once per freshness window.
#[derive(Debug, Default)]
pub(crate) struct ChannelList {
    channels: Vec<ListedChannel>,
    answered_at: Option<SystemTime>,
    loading: bool,
    too_large: bool,
}

impl ChannelList {
    /// Whether the caller should send `LIST` now: nothing is in flight and the last answer, or
    /// failure, is older than the window.
    pub(crate) fn claim(&mut self, now: SystemTime) -> bool {
        let fresh = self
            .answered_at
            .is_some_and(|at| now.duration_since(at).is_ok_and(|age| age < LIST_FRESH_FOR));
        let claim = !self.loading && !self.too_large && !fresh;
        self.loading |= claim;
        claim
    }

    /// A failure keeps the previous list.
    pub(crate) fn finish(&mut self, outcome: ListOutcome, now: SystemTime) {
        self.loading = false;
        self.answered_at = Some(now);
        match outcome {
            ListOutcome::Listed(channels) => self.channels = channels,
            ListOutcome::TooLarge => {
                self.too_large = true;
                self.channels.clear();
            }
            ListOutcome::Failed => {}
        }
    }

    pub(crate) fn channels(&self) -> &[ListedChannel] {
        &self.channels
    }

    pub(crate) const fn loading(&self) -> bool {
        self.loading
    }
}

/// Whether the server filters `LIST` by mask, which design 42 takes to mean a network too big
/// to list whole.
pub(crate) fn searches_by_mask(elist: Option<&str>) -> bool {
    elist.is_some_and(|filters| {
        filters
            .chars()
            .any(|filter| filter.eq_ignore_ascii_case(&'m'))
    })
}

/// The `LIST` mask for a typed term of three or more characters, or none for a term that would
/// widen or split the mask.
pub(crate) fn channel_search_mask(term: &str) -> Option<String> {
    (term.chars().count() >= MIN_SEARCHED_TERM
        && !term.contains(|character: char| "*?,".contains(character) || character.is_whitespace()))
    .then(|| format!("*{term}*"))
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    use super::{ChannelList, LIST_FRESH_FOR, ListOutcome, channel_search_mask, searches_by_mask};
    use crate::open_panel::ListedChannel;

    fn at(seconds: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(1_800_000_000 + seconds)
    }

    fn lounge() -> Vec<ListedChannel> {
        vec![ListedChannel {
            name: "#lounge".into(),
            topic: Some("the living room".into()),
            users: 24,
        }]
    }

    #[test]
    fn one_list_serves_every_open_within_the_window() {
        let mut list = ChannelList::default();

        assert!(list.claim(at(0)));
        assert!(!list.claim(at(1)));
        assert!(list.loading());
        list.finish(ListOutcome::Listed(lounge()), at(2));

        assert!(!list.loading());
        assert_eq!(list.channels(), lounge());
        assert!(!list.claim(at(2) + LIST_FRESH_FOR - Duration::from_secs(1)));
        assert!(list.claim(at(2) + LIST_FRESH_FOR));
        assert_eq!(list.channels(), lounge());
    }

    #[test]
    fn a_failure_keeps_the_old_list_and_waits_out_the_window_too() {
        let mut list = ChannelList::default();
        assert!(list.claim(at(0)));
        list.finish(ListOutcome::Listed(lounge()), at(0));
        assert!(list.claim(at(400)));

        list.finish(ListOutcome::Failed, at(401));

        assert_eq!(list.channels(), lounge());
        assert!(!list.claim(at(402)));
        assert!(list.claim(at(401) + LIST_FRESH_FOR));
    }

    #[test]
    fn a_list_too_large_for_papo_is_never_asked_for_again() {
        let mut list = ChannelList::default();
        assert!(list.claim(at(0)));

        list.finish(ListOutcome::TooLarge, at(1));

        assert!(list.channels().is_empty());
        assert!(!list.claim(at(1) + LIST_FRESH_FOR * 10));
    }

    #[test]
    fn a_clock_that_went_back_asks_once_more() {
        let mut list = ChannelList::default();
        assert!(list.claim(at(100)));
        list.finish(ListOutcome::Listed(lounge()), at(100));

        assert!(list.claim(at(50)));
    }

    #[test]
    fn only_servers_that_filter_by_mask_count_as_big() {
        assert!(searches_by_mask(Some("CMNTU")));
        assert!(searches_by_mask(Some("mnu")));
        assert!(!searches_by_mask(Some("U")));
        assert!(!searches_by_mask(Some("")));
        assert!(!searches_by_mask(None));
    }

    #[test]
    fn a_search_mask_needs_three_plain_characters() {
        assert_eq!(channel_search_mask("rust"), Some("*rust*".into()));
        assert_eq!(channel_search_mask("café"), Some("*café*".into()));
        assert_eq!(channel_search_mask("ru"), None);
        assert_eq!(channel_search_mask("ru*t"), None);
        assert_eq!(channel_search_mask("a,b,c"), None);
        assert_eq!(channel_search_mask("big room"), None);
    }
}

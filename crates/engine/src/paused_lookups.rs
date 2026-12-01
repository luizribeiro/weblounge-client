//! Server lookups keyed by what the user types: asked only after a typing pause, one at a time,
//! and answered once per key for the session (design 42 "Server load budget").

use std::{collections::HashMap, time::Duration};

/// How long typing must stop before a lookup goes out.
pub(crate) const TYPING_PAUSE: Duration = Duration::from_millis(400);
const ANSWER_LIMIT: usize = 256;

/// Identifies one scheduled pause; only the latest one can start a lookup.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct PauseTicket(u64);

#[derive(Debug)]
pub(crate) struct PausedLookups<V> {
    answers: HashMap<String, V>,
    asking: Option<String>,
    wanted: Option<Wanted>,
    next_ticket: u64,
}

#[derive(Debug)]
struct Wanted {
    key: String,
    ticket: PauseTicket,
    paused: bool,
}

impl<V> Default for PausedLookups<V> {
    fn default() -> Self {
        Self {
            answers: HashMap::new(),
            asking: None,
            wanted: None,
            next_ticket: 0,
        }
    }
}

impl<V> PausedLookups<V> {
    pub(crate) fn answer(&self, key: &str) -> Option<&V> {
        self.answers.get(key)
    }

    /// Whether a lookup for `key` waits for its pause, for its turn, or for the server.
    pub(crate) fn pending(&self, key: &str) -> bool {
        self.asking.as_deref() == Some(key)
            || self.wanted.as_ref().is_some_and(|wanted| wanted.key == key)
    }

    /// The user now types `key`, or something that needs no lookup. Returns the pause to wait
    /// for, unless `key` is answered, being asked, or already waiting.
    pub(crate) fn want(&mut self, key: Option<String>) -> Option<PauseTicket> {
        let key =
            key.filter(|key| !self.answers.contains_key(key) && self.asking.as_ref() != Some(key));
        let Some(key) = key else {
            self.wanted = None;
            return None;
        };
        if self.wanted.as_ref().is_some_and(|wanted| wanted.key == key) {
            return None;
        }
        self.next_ticket += 1;
        let ticket = PauseTicket(self.next_ticket);
        self.wanted = Some(Wanted {
            key,
            ticket,
            paused: false,
        });
        Some(ticket)
    }

    /// The pause for `ticket` ended. Returns the key to ask now, unless typing went on or
    /// another lookup is in flight; then it waits for that answer.
    pub(crate) fn paused(&mut self, ticket: PauseTicket) -> Option<String> {
        let wanted = self
            .wanted
            .as_mut()
            .filter(|wanted| wanted.ticket == ticket)?;
        wanted.paused = true;
        self.ask_next()
    }

    /// Keeps the server's answer for `key`, whatever the user types now. Returns the next key to
    /// ask, when the user paused on one while this was in flight.
    pub(crate) fn answered(&mut self, key: String, value: V) -> Option<String> {
        if self.asking.as_ref() == Some(&key) {
            self.asking = None;
        }
        if self.wanted.as_ref().is_some_and(|wanted| wanted.key == key) {
            self.wanted = None;
        }
        if self.answers.len() >= ANSWER_LIMIT {
            self.answers.clear();
        }
        self.answers.insert(key, value);
        self.ask_next()
    }

    fn ask_next(&mut self) -> Option<String> {
        if self.asking.is_some() || !self.wanted.as_ref().is_some_and(|wanted| wanted.paused) {
            return None;
        }
        let key = self.wanted.take()?.key;
        self.asking = Some(key.clone());
        Some(key)
    }
}

#[cfg(test)]
mod tests {
    use super::{ANSWER_LIMIT, PausedLookups};

    fn typed(lookups: &mut PausedLookups<bool>, text: &str) -> Option<super::PauseTicket> {
        lookups.want(Some(text.into()))
    }

    #[test]
    fn only_the_pause_after_the_last_keystroke_asks() {
        let mut lookups = PausedLookups::default();
        let tickets = ["ca", "car", "caro", "carol"]
            .map(|text| typed(&mut lookups, text).expect("each new text waits for a pause"));

        for ticket in &tickets[..3] {
            assert_eq!(lookups.paused(*ticket), None);
        }
        assert!(lookups.pending("carol"));
        assert_eq!(lookups.paused(tickets[3]), Some("carol".into()));
        assert!(lookups.pending("carol"));
        assert_eq!(lookups.answered("carol".into(), true), None);

        assert!(!lookups.pending("carol"));
        assert_eq!(lookups.answer("carol"), Some(&true));
        assert_eq!(typed(&mut lookups, "carol"), None);
    }

    #[test]
    fn the_same_text_again_keeps_its_pause() {
        let mut lookups = PausedLookups::<bool>::default();
        let first = typed(&mut lookups, "carol").expect("waits");

        assert_eq!(typed(&mut lookups, "carol"), None);
        assert_eq!(lookups.paused(first), Some("carol".into()));
        assert_eq!(typed(&mut lookups, "carol"), None);
    }

    #[test]
    fn a_query_that_needs_nothing_cancels_the_waiting_one() {
        let mut lookups = PausedLookups::<bool>::default();
        let ticket = typed(&mut lookups, "carol").expect("waits");

        assert_eq!(lookups.want(None), None);

        assert_eq!(lookups.paused(ticket), None);
        assert!(!lookups.pending("carol"));
    }

    #[test]
    fn one_lookup_flies_at_a_time_and_the_latest_pause_goes_next() {
        let mut lookups = PausedLookups::default();
        let carol = typed(&mut lookups, "carol").expect("waits");
        assert_eq!(lookups.paused(carol), Some("carol".into()));
        let ruth = typed(&mut lookups, "ruth").expect("waits");
        let ruthie = typed(&mut lookups, "ruthie").expect("waits");

        assert_eq!(lookups.paused(ruth), None);
        assert_eq!(lookups.paused(ruthie), None);
        assert!(lookups.pending("ruthie"));
        assert_eq!(
            lookups.answered("carol".into(), true),
            Some("ruthie".into())
        );
        assert_eq!(lookups.answered("ruthie".into(), false), None);

        assert_eq!(lookups.answer("carol"), Some(&true));
        assert_eq!(lookups.answer("ruthie"), Some(&false));
        assert_eq!(lookups.answer("ruth"), None);
    }

    #[test]
    fn typing_the_text_in_flight_waits_for_its_answer_instead_of_asking_again() {
        let mut lookups = PausedLookups::<bool>::default();
        let carol = typed(&mut lookups, "carol").expect("waits");
        assert_eq!(lookups.paused(carol), Some("carol".into()));
        _ = typed(&mut lookups, "caro");

        assert_eq!(typed(&mut lookups, "carol"), None);
        assert!(lookups.pending("carol"));
        assert!(!lookups.pending("caro"));
    }

    #[test]
    fn answers_stay_bounded() {
        let mut lookups = PausedLookups::default();
        for index in 0..ANSWER_LIMIT {
            lookups.answered(format!("nick{index}"), true);
        }
        assert_eq!(lookups.answer("nick0"), Some(&true));

        lookups.answered("one-more".into(), false);

        assert_eq!(lookups.answer("nick0"), None);
        assert_eq!(lookups.answer("one-more"), Some(&false));
    }
}

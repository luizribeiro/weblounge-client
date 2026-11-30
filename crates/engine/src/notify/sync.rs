use std::time::Duration;

use weblounge_notify_rules::{KeyWrite, Refusal, Rules, decode, encode};

use super::{Edit, NotifySaveState};
use crate::{EngineMessageKey, backoff};

const FIRST_RETRY: Duration = Duration::from_secs(15);
/// Ergo's own-metadata throttle refills over two minutes.
const MAX_RETRY: Duration = Duration::from_secs(120);

/// How long to wait before retrying a request to the rules key after `failures` in a row.
pub(crate) fn retry_delay(failures: u32) -> Duration {
    backoff::exponential(FIRST_RETRY, MAX_RETRY, failures)
}

/// A network's stored rules value and the edits shown on top of it before they are stored.
///
/// One write is out at a time; edits made meanwhile wait and leave together in the next, encoded
/// over the newest value known then, so a change from another device in between is kept.
pub(crate) struct RulesSync {
    stored: String,
    writing: Writing,
    waiting: Vec<Edit>,
    last: Outcome,
    rate_limits: u32,
}

enum Writing {
    Idle,
    Sent(Vec<Edit>),
    BackingOff,
}

#[derive(Clone, Copy)]
enum Outcome {
    Saved,
    Failed(EngineMessageKey),
    Full,
}

impl RulesSync {
    /// Starts from the stored value, `""` when there is none.
    pub(crate) const fn new(stored: String) -> Self {
        Self {
            stored,
            writing: Writing::Idle,
            waiting: Vec::new(),
            last: Outcome::Saved,
            rate_limits: 0,
        }
    }

    /// The rules as shown: the stored ones with every unstored edit applied.
    pub(crate) fn rules(&self) -> Rules {
        let mut rules = decode(&self.stored);
        for edit in self.sent().iter().chain(&self.waiting) {
            edit.apply(&mut rules);
        }
        rules
    }

    pub(crate) fn save_state(&self) -> NotifySaveState {
        if self.newer_format() {
            return NotifySaveState::NewerFormat;
        }
        if !matches!(self.writing, Writing::Idle) || !self.waiting.is_empty() {
            return NotifySaveState::Saving;
        }
        match self.last {
            Outcome::Saved => NotifySaveState::Saved,
            Outcome::Failed(message_key) => NotifySaveState::Failed { message_key },
            Outcome::Full => NotifySaveState::Full,
        }
    }

    /// Shows `edit` at once, unless storing it would be refused.
    pub(crate) fn edit(&mut self, edit: Edit) -> Result<(), Refusal> {
        let mut rules = self.rules();
        edit.apply(&mut rules);
        encode(&rules, Some(&self.stored))?;
        self.waiting.push(edit);
        Ok(())
    }

    /// Another device stored `value`; edits not yet stored stay shown on top of it.
    pub(crate) fn stored_elsewhere(&mut self, value: String) {
        self.stored = value;
    }

    /// The next write, when none is out and edits wait that change the stored value.
    pub(crate) fn start_write(&mut self) -> Option<KeyWrite> {
        if !matches!(self.writing, Writing::Idle) || self.waiting.is_empty() {
            return None;
        }
        let edits = std::mem::take(&mut self.waiting);
        let mut rules = decode(&self.stored);
        for edit in &edits {
            edit.apply(&mut rules);
        }
        match encode(&rules, Some(&self.stored)) {
            Ok(write) if self.holds(&write) => {
                self.last = Outcome::Saved;
                None
            }
            Ok(write) => {
                self.writing = Writing::Sent(edits);
                Some(write)
            }
            Err(Refusal::Budget) => {
                self.last = Outcome::Full;
                None
            }
            Err(Refusal::NewerFormat) => None,
        }
    }

    /// The write was stored as `value` (`""` once deleted); returns the next one.
    pub(crate) fn write_stored(&mut self, value: String) -> Option<KeyWrite> {
        self.stored = value;
        self.writing = Writing::Idle;
        self.last = Outcome::Saved;
        self.rate_limits = 0;
        self.start_write()
    }

    /// The server throttled the write: its edits stay shown and wait, with any made meanwhile,
    /// for a retry after the returned delay.
    pub(crate) fn write_rate_limited(&mut self) -> Duration {
        if let Writing::Sent(edits) = std::mem::replace(&mut self.writing, Writing::BackingOff) {
            self.waiting.splice(0..0, edits);
        }
        self.rate_limits = self.rate_limits.saturating_add(1);
        retry_delay(self.rate_limits)
    }

    /// The delay after a throttled write is over: the retry, with whatever waits by then.
    pub(crate) fn retry(&mut self) -> Option<KeyWrite> {
        if matches!(self.writing, Writing::BackingOff) {
            self.writing = Writing::Idle;
        }
        self.start_write()
    }

    /// The write was refused: its edits are undone. Returns the next write.
    pub(crate) fn write_failed(&mut self, reason: EngineMessageKey) -> Option<KeyWrite> {
        self.writing = Writing::Idle;
        self.last = Outcome::Failed(reason);
        self.start_write()
    }

    fn sent(&self) -> &[Edit] {
        match &self.writing {
            Writing::Sent(edits) => edits,
            Writing::Idle | Writing::BackingOff => &[],
        }
    }

    fn holds(&self, write: &KeyWrite) -> bool {
        match write {
            KeyWrite::Set(value) => *value == self.stored,
            KeyWrite::Delete => self.stored.is_empty(),
        }
    }

    fn newer_format(&self) -> bool {
        encode(&Rules::default(), Some(&self.stored)) == Err(Refusal::NewerFormat)
    }
}

#[cfg(test)]
#[path = "sync_tests.rs"]
mod tests;

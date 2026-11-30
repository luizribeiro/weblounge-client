use weblounge_notify_rules::{KeyWrite, Refusal, Rules, decode, encode};

use super::{Edit, NotifySaveState};
use crate::EngineMessageKey;

/// A network's stored rules value and the edits shown on top of it before they are stored.
///
/// One write is out at a time; edits made meanwhile wait and leave together in the next, encoded
/// over the newest value known then, so a change from another device in between is kept.
pub(crate) struct RulesSync {
    stored: String,
    writing: Writing,
    waiting: Vec<Edit>,
    last: Outcome,
}

enum Writing {
    Idle,
    Sent(Vec<Edit>),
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
        if matches!(self.writing, Writing::Sent(_)) || !self.waiting.is_empty() {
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
            Writing::Idle => &[],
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

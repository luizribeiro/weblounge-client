use weblounge_notify_rules::{FoldedName, KeyWrite, Level, Refusal, decode};

use super::RulesSync;
use crate::EngineMessageKey;
use crate::notify::{Edit, NotifySaveState};

fn name(name: &str) -> FoldedName {
    FoldedName::new(name).expect("valid name")
}

fn mute(channel: &str) -> Edit {
    Edit::ChannelMute(name(channel), true)
}

fn set(value: &str) -> KeyWrite {
    KeyWrite::Set(value.into())
}

/// Nearly 330 bytes of exceptions, so one more passes the key's budget.
fn nearly_full() -> String {
    let channels: Vec<String> = (0..27).map(|n| format!("#channel-{n:02}")).collect();
    format!("1 q={}", channels.join(","))
}

#[test]
fn an_edit_shows_at_once_and_saves_in_one_write() {
    let mut sync = RulesSync::new("1 l=a".into());

    sync.edit(mute("#random")).expect("fits");

    assert_eq!(sync.rules(), decode("1 l=a q=#random"));
    assert_eq!(sync.save_state(), NotifySaveState::Saving);
    assert_eq!(sync.start_write(), Some(set("1 l=a q=#random")));
    assert_eq!(sync.write_stored("1 l=a q=#random".into()), None);
    assert_eq!(sync.save_state(), NotifySaveState::Saved);
}

#[test]
fn edits_made_while_a_write_is_out_leave_together_in_the_next() {
    let mut sync = RulesSync::new(String::new());
    sync.edit(mute("#random")).expect("fits");
    assert_eq!(sync.start_write(), Some(set("1 q=#random")));

    sync.edit(Edit::NetworkLevel(Level::Nothing)).expect("fits");
    sync.edit(Edit::ChannelLevel(name("#ops"), Some(Level::Every)))
        .expect("fits");

    assert_eq!(sync.start_write(), None);
    assert_eq!(sync.rules(), decode("1 l=n a=#ops q=#random"));
    assert_eq!(
        sync.write_stored("1 q=#random".into()),
        Some(set("1 l=n a=#ops q=#random"))
    );
}

#[test]
fn edits_apply_to_what_another_device_stored_meanwhile() {
    let mut sync = RulesSync::new("1 q=#random".into());
    sync.edit(Edit::Reset(name("#random"))).expect("fits");

    sync.stored_elsewhere("1 q=#random,bender kw=deploy".into());

    assert_eq!(sync.rules(), decode("1 q=bender"));
    assert_eq!(sync.start_write(), Some(set("1 q=bender kw=deploy")));
}

#[test]
fn undoing_an_edit_before_it_leaves_writes_nothing() {
    let mut sync = RulesSync::new(String::new());
    sync.edit(mute("#random")).expect("fits");
    sync.edit(Edit::Reset(name("#random"))).expect("fits");

    assert_eq!(sync.start_write(), None);
    assert_eq!(sync.save_state(), NotifySaveState::Saved);
}

#[test]
fn an_edit_past_the_budget_is_refused_and_not_shown() {
    let mut sync = RulesSync::new(nearly_full());

    assert_eq!(sync.edit(mute("#one-too-many")), Err(Refusal::Budget));
    assert_eq!(sync.rules(), decode(&nearly_full()));
    assert_eq!(sync.start_write(), None);
}

#[test]
fn a_write_that_no_longer_fits_after_another_device_grew_the_key_is_full() {
    let mut sync = RulesSync::new(String::new());
    sync.edit(mute("#one-too-many")).expect("fits");

    sync.stored_elsewhere(nearly_full());

    assert_eq!(sync.start_write(), None);
    assert_eq!(sync.rules(), decode(&nearly_full()));
    assert_eq!(sync.save_state(), NotifySaveState::Full);
}

#[test]
fn rules_in_a_newer_format_are_never_rewritten() {
    let mut sync = RulesSync::new("2 l=a".into());

    assert_eq!(sync.save_state(), NotifySaveState::NewerFormat);
    assert_eq!(sync.edit(mute("#random")), Err(Refusal::NewerFormat));
    assert_eq!(sync.start_write(), None);
}

#[test]
fn a_refused_write_is_undone_and_the_edits_after_it_still_leave() {
    let mut sync = RulesSync::new(String::new());
    sync.edit(mute("#random")).expect("fits");
    assert_eq!(sync.start_write(), Some(set("1 q=#random")));
    sync.edit(mute("#ops")).expect("fits");

    assert_eq!(
        sync.write_failed(EngineMessageKey::Offline),
        Some(set("1 q=#ops"))
    );
    assert_eq!(sync.rules(), decode("1 q=#ops"));
    assert_eq!(sync.write_failed(EngineMessageKey::Offline), None);
    assert_eq!(sync.rules(), decode(""));
    assert_eq!(
        sync.save_state(),
        NotifySaveState::Failed {
            message_key: EngineMessageKey::Offline
        }
    );
}

#[test]
fn a_throttled_write_stays_shown_and_retries_with_later_edits_after_a_growing_delay() {
    let mut sync = RulesSync::new(String::new());
    sync.edit(mute("#random")).expect("fits");
    assert_eq!(sync.start_write(), Some(set("1 q=#random")));

    let first_delay = sync.write_rate_limited();
    sync.edit(mute("#ops")).expect("fits");

    assert_eq!(sync.rules(), decode("1 q=#ops,#random"));
    assert_eq!(sync.save_state(), NotifySaveState::Saving);
    assert_eq!(sync.start_write(), None);
    assert_eq!(sync.retry(), Some(set("1 q=#ops,#random")));
    assert!(sync.write_rate_limited() > first_delay);
    assert_eq!(sync.retry(), Some(set("1 q=#ops,#random")));
    assert_eq!(sync.write_stored("1 q=#ops,#random".into()), None);
    assert_eq!(sync.save_state(), NotifySaveState::Saved);
}

use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use super::{RunningNetwork, RuntimeState, lock, send_events, spawn_task};
use crate::{
    EngineToUi,
    notify::{self, NetworkRules, Source},
};

/// What a papo event means for the network's rules.
#[derive(Clone, Copy)]
pub(super) enum RulesEvent {
    Connected,
}

impl RulesEvent {
    pub(super) const fn of(event: &papo::Event) -> Option<Self> {
        match event {
            papo::Event::Connected(_) => Some(Self::Connected),
            _ => None,
        }
    }
}

pub(super) fn handle(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    event: RulesEvent,
) {
    match event {
        RulesEvent::Connected => load(state, outbound, instance),
    }
}

/// Loads the rules from where the new connection says they live.
fn load(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
) {
    let Some((source, label, storage)) = with_network(state, instance, |running, storage| {
        let source = Source::detect(&running.client.snapshot());
        (source, running.model.label().to_owned(), storage)
    }) else {
        return;
    };
    if source != Source::Device {
        return;
    }
    let (state, outbound) = (Arc::clone(state), outbound.clone());
    spawn_task(async move {
        let stored = notify::device::load(storage.as_ref(), &label)
            .await
            .unwrap_or_default();
        install(&state, &outbound, instance, source, stored);
    });
}

/// Keeps edits not yet stored when the rules are reloaded from where they already lived.
fn install(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    source: Source,
    stored: String,
) {
    let mut guard = lock(state);
    let Some(running) = running_mut(&mut guard, instance) else {
        return;
    };
    match &mut running.notify {
        Some(rules) if rules.source == source => rules.sync.stored_elsewhere(stored),
        rules => *rules = Some(NetworkRules::new(source, stored)),
    }
    let events = publish(running);
    drop(guard);
    send_events(outbound, events);
}

/// Each conversation's projection that changed, then the network's rules.
pub(super) fn publish(running: &mut RunningNetwork) -> Vec<EngineToUi> {
    let Some(rules) = &running.notify else {
        return Vec::new();
    };
    let snapshot = running.client.snapshot();
    let mut events = running.model.set_notify_rules(rules.effective());
    events.push(EngineToUi::NotifyRulesChanged {
        network_id: running.model.id(),
        rules: rules.view(|name| snapshot.isupport().is_channel(name)),
    });
    events
}

fn running_mut(state: &mut RuntimeState, instance: u64) -> Option<&mut RunningNetwork> {
    state
        .network
        .as_mut()
        .filter(|running| running.instance == instance)
}

fn with_network<T>(
    state: &Arc<Mutex<RuntimeState>>,
    instance: u64,
    read: impl FnOnce(&RunningNetwork, super::RuntimeStorage) -> T,
) -> Option<T> {
    let guard = lock(state);
    let storage = guard.storage.clone();
    guard
        .network
        .as_ref()
        .filter(|running| running.instance == instance)
        .map(|running| read(running, storage))
}

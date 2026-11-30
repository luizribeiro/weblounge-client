use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use tokio::sync::mpsc;
use weblounge_notify_rules::{FoldedName, KeyWrite, Refusal};

use super::{RunningNetwork, RuntimeState, lock, rejected_command, send_events, spawn_task};
use crate::{
    EngineMessageKey, EngineToUi, NetworkId,
    name_key::NameKey,
    notify::{self, Edit, NetworkRules, NotifyChange, NotifyConversation, Source},
    storage::KvBackend,
};

mod server_key;

/// What a papo event means for the network's rules.
pub(super) enum RulesEvent {
    Connected,
    /// A session of this account stored the rules key; `None` once it was removed.
    Stored(Option<papo::MetadataValue>),
}

impl RulesEvent {
    pub(super) fn of(event: &papo::Event, state: &papo::State) -> Option<Self> {
        match event {
            papo::Event::Connected(_) => Some(Self::Connected),
            papo::Event::MetadataChanged(changed) if server_key::is_own(changed, state) => {
                Some(Self::Stored(changed.value.clone()))
            }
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
        RulesEvent::Stored(value) => stored_elsewhere(state, outbound, instance, value),
    }
}

/// Loads the rules from where the new connection says they live.
fn load(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
) {
    let Some((source, client, label, storage)) =
        with_network(state, instance, |running, storage| {
            let source = Source::detect(&running.client.snapshot());
            let label = running.model.label().to_owned();
            (source, running.client.clone(), label, storage)
        })
    else {
        return;
    };
    let (state, outbound) = (Arc::clone(state), outbound.clone());
    spawn_task(async move {
        let stored = match source {
            Source::Server { .. } => match server_key::read(&client).await {
                Ok(value) => value.map(|value| value.value).unwrap_or_default(),
                Err(_) => return,
            },
            Source::Device => notify::device::load(storage.as_ref(), &label)
                .await
                .unwrap_or_default(),
        };
        install(&state, &outbound, instance, source, stored);
    });
}

fn stored_elsewhere(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    value: Option<papo::MetadataValue>,
) {
    let mut guard = lock(state);
    let Some(running) = running_mut(&mut guard, instance) else {
        return;
    };
    let Some(rules) = running
        .notify
        .as_mut()
        .filter(|rules| matches!(rules.source, Source::Server { .. }))
    else {
        return;
    };
    rules
        .sync
        .stored_elsewhere(value.map(|value| value.value).unwrap_or_default());
    let events = publish(running);
    drop(guard);
    send_events(outbound, events);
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

pub(super) fn change(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    command_id: String,
    network_id: NetworkId,
    change: &NotifyChange,
) -> Vec<EngineToUi> {
    let mut guard = lock(state);
    let Some(running) = guard
        .network
        .as_mut()
        .filter(|running| running.model.id() == network_id)
    else {
        return rejected_command(command_id, EngineMessageKey::NetworkNotFound);
    };
    let edit = match edit_for(running, change) {
        Ok(edit) => edit,
        Err(message_key) => return rejected_command(command_id, message_key),
    };
    let connected = running.client.snapshot().is_connected();
    let Some(rules) = running
        .notify
        .as_mut()
        .filter(|rules| connected || rules.source == Source::Device)
    else {
        return rejected_command(command_id, EngineMessageKey::Offline);
    };
    if let Err(refusal) = rules.sync.edit(edit) {
        return rejected_command(command_id, refusal_key(refusal));
    }
    let write = rules.sync.start_write().map(|write| (rules.source, write));
    let mut events = publish(running);
    let instance = running.instance;
    drop(guard);
    if let Some((source, write)) = write {
        spawn_writes(state, outbound, instance, source, write);
    }
    events.push(EngineToUi::CommandResult { id: command_id });
    events
}

fn edit_for(running: &RunningNetwork, change: &NotifyChange) -> Result<Edit, EngineMessageKey> {
    let conversation = |buffer_id| {
        running
            .model
            .name_key(buffer_id)
            .ok_or(EngineMessageKey::NotifyConversationRequired)
    };
    Ok(match change {
        NotifyChange::NetworkLevel { level } => Edit::NetworkLevel((*level).into()),
        NotifyChange::ConversationLevel { buffer_id, level } => match conversation(*buffer_id)? {
            NameKey::Channel(channel) => {
                Edit::ChannelLevel(folded(channel.key())?, level.map(Into::into))
            }
            NameKey::Direct(_) => return Err(EngineMessageKey::NotifyDirectLevel),
        },
        NotifyChange::Mute { buffer_id, muted } => match conversation(*buffer_id)? {
            NameKey::Channel(channel) => Edit::ChannelMute(folded(channel.key())?, *muted),
            NameKey::Direct(nick) => Edit::DirectMute(folded(nick.key())?, *muted),
        },
        NotifyChange::Reset { conversation } => match conversation {
            NotifyConversation::Channel { name } | NotifyConversation::Direct { nick: name } => {
                Edit::Reset(folded(name)?)
            }
        },
    })
}

fn folded(name: &str) -> Result<FoldedName, EngineMessageKey> {
    FoldedName::new(name).map_err(|_| EngineMessageKey::NotifyConversationRequired)
}

const fn refusal_key(refusal: Refusal) -> EngineMessageKey {
    match refusal {
        Refusal::Budget => EngineMessageKey::NotifyRulesFull,
        Refusal::NewerFormat => EngineMessageKey::NotifyRulesNewerFormat,
    }
}

/// Stores one write after another until no edit waits. Only one runs per network: the rules
/// hand out the next write only once the last one settled.
fn spawn_writes(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    source: Source,
    first: KeyWrite,
) {
    let (state, outbound) = (Arc::clone(state), outbound.clone());
    spawn_task(async move {
        let mut write = first;
        loop {
            let Some((client, label, storage)) =
                with_network(&state, instance, |running, storage| {
                    let label = running.model.label().to_owned();
                    (running.client.clone(), label, storage)
                })
            else {
                return;
            };
            let written = match source {
                Source::Server { .. } => store_on_server(&client, &write).await,
                Source::Device => store_on_device(storage.as_ref(), &label, write).await,
            };
            write = match settle(&state, &outbound, instance, source, written) {
                Some(Step::Write(next)) => next,
                Some(Step::RetryAfter(wait)) => {
                    super::delay(wait).await;
                    match retry(&state, instance, source) {
                        Some(next) => next,
                        None => return,
                    }
                }
                None => return,
            };
        }
    });
}

/// How a write ended.
enum Written {
    Stored(String),
    Failed(EngineMessageKey),
    RateLimited,
}

/// What the writer does after a write ended.
enum Step {
    Write(KeyWrite),
    RetryAfter(Duration),
}

/// papo reports Ergo's `RATE_LIMITED` without its retry-after, so the rules pick the delay.
async fn store_on_server(client: &papo::Client, write: &KeyWrite) -> Written {
    match server_key::store(client, write).await {
        Ok(stored) => Written::Stored(stored.map(|value| value.value).unwrap_or_default()),
        Err(papo::Error::Server(refused)) if refused.refusal() == papo::Refusal::RateLimited => {
            Written::RateLimited
        }
        Err(papo::Error::Disconnected(_) | papo::Error::Interrupted(_)) => {
            Written::Failed(EngineMessageKey::Offline)
        }
        Err(_) => Written::Failed(EngineMessageKey::CommandRefused),
    }
}

async fn store_on_device<B: KvBackend>(storage: &B, label: &str, write: KeyWrite) -> Written {
    if notify::device::store(storage, label, &write).await.is_err() {
        return Written::Failed(EngineMessageKey::StorageUnavailable);
    }
    Written::Stored(match write {
        KeyWrite::Set(value) => value,
        KeyWrite::Delete => String::new(),
    })
}

/// Applies a write's outcome to the rules it was made for, and says what the writer does next.
fn settle(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    source: Source,
    written: Written,
) -> Option<Step> {
    let mut guard = lock(state);
    let running = running_mut(&mut guard, instance)?;
    let rules = running
        .notify
        .as_mut()
        .filter(|rules| rules.source == source)?;
    let next = match written {
        Written::Stored(value) => rules.sync.write_stored(value).map(Step::Write),
        Written::Failed(reason) => rules.sync.write_failed(reason).map(Step::Write),
        Written::RateLimited => Some(Step::RetryAfter(rules.sync.write_rate_limited())),
    };
    let events = publish(running);
    drop(guard);
    send_events(outbound, events);
    next
}

fn retry(state: &Arc<Mutex<RuntimeState>>, instance: u64, source: Source) -> Option<KeyWrite> {
    let mut guard = lock(state);
    running_mut(&mut guard, instance)?
        .notify
        .as_mut()
        .filter(|rules| rules.source == source)?
        .sync
        .retry()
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

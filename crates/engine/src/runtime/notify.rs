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

mod command;
mod server_key;

pub(super) use command::run as run_command;

/// What a papo event means for the network's rules.
pub(super) enum RulesEvent {
    Connected,
    /// A session of this account stored the rules key; `None` once it was removed.
    Stored(Option<papo::MetadataValue>),
    /// This account left the channel.
    Parted(papo::ChannelName),
}

impl RulesEvent {
    pub(super) fn of(event: &papo::Event, state: &papo::State) -> Option<Self> {
        match event {
            papo::Event::Connected(_) => Some(Self::Connected),
            papo::Event::MetadataChanged(changed) if server_key::is_own(changed, state) => {
                Some(Self::Stored(changed.value.clone()))
            }
            papo::Event::Parted(parted) if parted.actor_party == papo::Party::Me => {
                Some(Self::Parted(parted.channel.name()))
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
        RulesEvent::Parted(channel) => forget_channel(state, outbound, instance, &channel),
    }
}

/// Loads the rules from where the new connection says they live.
fn load(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
) {
    let Some(RulesIo {
        client,
        label,
        storage,
    }) = rules_io(state, instance)
    else {
        return;
    };
    match Source::detect(&client.snapshot()) {
        source @ Source::Server { .. } => {
            let (state, outbound) = (Arc::clone(state), outbound.clone());
            spawn_task(async move {
                let Some(value) = retrying(&client, || server_key::read(&client)).await else {
                    return;
                };
                if value.as_ref().is_some_and(server_key::is_public) {
                    leave_public_key(&state, &outbound, instance);
                    return;
                }
                let device_copy = notify::device::load(storage.as_ref(), &label)
                    .await
                    .unwrap_or_default();
                let absent = value.is_none();
                if !absent && !device_copy.is_empty() {
                    _ = notify::device::store(storage.as_ref(), &label, &KeyWrite::Delete).await;
                }
                install(&state, &outbound, instance, source, server_key::text(value));
                if absent && !device_copy.is_empty() {
                    upload_device_copy(&state, &outbound, instance, &device_copy);
                }
            });
        }
        Source::Device => load_from_device(state, outbound, instance),
    }
}

/// Rules kept on this device while the server didn't keep them (before it advertised the
/// token) move to the server, which pushes by them. A refused upload leaves the device copy
/// for the next connection.
fn upload_device_copy(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    device_copy: &str,
) {
    let mut guard = lock(state);
    let Some(running) = running_mut(&mut guard, instance) else {
        return;
    };
    let adopt = Edit::Adopt(weblounge_notify_rules::decode(device_copy));
    let Ok(events) = apply_edit(state, outbound, running, adopt) else {
        return;
    };
    if let Some(rules) = running.notify.as_mut() {
        rules.uploading_device_copy = true;
    }
    drop(guard);
    send_events(outbound, events);
}

fn uploading_device_copy(state: &Arc<Mutex<RuntimeState>>, instance: u64, source: Source) -> bool {
    let mut guard = lock(state);
    running_mut(&mut guard, instance)
        .and_then(|running| running.notify.as_ref())
        .is_some_and(|rules| rules.source == source && rules.uploading_device_copy)
}

fn load_from_device(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
) {
    let Some(RulesIo { label, storage, .. }) = rules_io(state, instance) else {
        return;
    };
    let (state, outbound) = (Arc::clone(state), outbound.clone());
    spawn_task(async move {
        let stored = notify::device::load(storage.as_ref(), &label)
            .await
            .unwrap_or_default();
        install(&state, &outbound, instance, Source::Device, stored);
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
    if value.as_ref().is_some_and(server_key::is_public) {
        drop(guard);
        leave_public_key(state, outbound, instance);
        return;
    }
    rules.sync.stored_elsewhere(server_key::text(value));
    let events = publish(running);
    drop(guard);
    send_events(outbound, events);
}

/// A server without the owner-only patch shows the key to everyone, so the rules leave it: this
/// device keeps them from then on, and the key is removed. Until the device's rules load there
/// are none, so a later sighting of the public key can't start a second departure.
fn leave_public_key(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
) {
    let client = {
        let mut guard = lock(state);
        let Some(running) = running_mut(&mut guard, instance) else {
            return;
        };
        running.notify = None;
        running.client.clone()
    };
    load_from_device(state, outbound, instance);
    spawn_task(async move {
        _ = retrying(&client, || server_key::remove(&client)).await;
    });
}

/// Retries `attempt` after a growing delay while the connection lasts; the next connection
/// loads the rules again anyway.
async fn retrying<T, Attempt>(
    client: &papo::Client,
    mut attempt: impl FnMut() -> Attempt,
) -> Option<T>
where
    Attempt: Future<Output = Result<T, papo::Error>>,
{
    let mut failures = 0_u32;
    loop {
        match attempt().await {
            Ok(value) => return Some(value),
            Err(_) if client.snapshot().is_connected() => {
                failures = failures.saturating_add(1);
                super::delay(notify::retry_delay(failures)).await;
            }
            Err(_) => return None,
        }
    }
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
    if !running
        .notify
        .as_ref()
        .is_some_and(|rules| connected || rules.source == Source::Device)
    {
        return rejected_command(command_id, EngineMessageKey::Offline);
    }
    match apply_edit(state, outbound, running, edit) {
        Ok(mut events) => {
            events.push(EngineToUi::CommandResult { id: command_id });
            events
        }
        Err(refusal) => rejected_command(command_id, refusal_key(refusal)),
    }
}

/// The engine's own PART ends the channel's exception, so stale channels don't use up the key
/// (N8). Closing a DM keeps the DM's, so a muted bot stays muted when it writes again.
fn forget_channel(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    instance: u64,
    channel: &papo::ChannelName,
) {
    let mut guard = lock(state);
    let Some(running) = running_mut(&mut guard, instance) else {
        return;
    };
    let Ok(name) = FoldedName::new(channel.key()) else {
        return;
    };
    let Ok(events) = apply_edit(state, outbound, running, Edit::Reset(name)) else {
        return;
    };
    drop(guard);
    send_events(outbound, events);
}

/// Shows `edit` at once and starts storing it, unless the rules refuse it.
fn apply_edit(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    running: &mut RunningNetwork,
    edit: Edit,
) -> Result<Vec<EngineToUi>, Refusal> {
    let Some(rules) = running.notify.as_mut() else {
        return Ok(Vec::new());
    };
    rules.sync.edit(edit)?;
    if let Some(write) = rules.sync.start_write() {
        spawn_writes(state, outbound, running.instance, rules.source, write);
    }
    Ok(publish(running))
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
            let Some(RulesIo {
                client,
                label,
                storage,
            }) = rules_io(&state, instance)
            else {
                return;
            };
            let written = match source {
                Source::Server { .. } => store_on_server(&client, &write).await,
                Source::Device => store_on_device(storage.as_ref(), &label, write).await,
            };
            if matches!(written, Written::Stored(_))
                && uploading_device_copy(&state, instance, source)
            {
                _ = notify::device::store(storage.as_ref(), &label, &KeyWrite::Delete).await;
            }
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
    Public,
}

/// What the writer does after a write ended.
enum Step {
    Write(KeyWrite),
    RetryAfter(Duration),
}

/// papo reports Ergo's `RATE_LIMITED` without its retry-after, so the rules pick the delay.
async fn store_on_server(client: &papo::Client, write: &KeyWrite) -> Written {
    match server_key::store(client, write).await {
        Ok(Some(stored)) if server_key::is_public(&stored) => Written::Public,
        Ok(stored) => Written::Stored(server_key::text(stored)),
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
    let uploaded = std::mem::take(&mut rules.uploading_device_copy);
    let next = match written {
        Written::Stored(value) => rules.sync.write_stored(value).map(Step::Write),
        Written::Failed(reason) => rules.sync.write_failed(reason).map(Step::Write),
        Written::RateLimited => {
            rules.uploading_device_copy = uploaded;
            Some(Step::RetryAfter(rules.sync.write_rate_limited()))
        }
        Written::Public => {
            drop(guard);
            leave_public_key(state, outbound, instance);
            return None;
        }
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

/// What a task needs to reach the network's rules, wherever they live.
struct RulesIo {
    client: papo::Client,
    /// Names the network's device record.
    label: String,
    storage: super::RuntimeStorage,
}

fn rules_io(state: &Arc<Mutex<RuntimeState>>, instance: u64) -> Option<RulesIo> {
    let guard = lock(state);
    let running = guard
        .network
        .as_ref()
        .filter(|running| running.instance == instance)?;
    Some(RulesIo {
        client: running.client.clone(),
        label: running.model.label().to_owned(),
        storage: guard.storage.clone(),
    })
}

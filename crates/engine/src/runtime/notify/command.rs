use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use super::super::{RunningNetwork, RuntimeState, lock, rejected_command};
use crate::{
    BufferId, EngineMessageKey, EngineToUi,
    commands::Command,
    name_key::NameKey,
    notify::{NotifyChange, NotifyConversation, NotifyLevel},
};

/// What `/mute`, `/unmute` and `/notify` change (design 41).
enum NotifyCommand {
    Mute(bool),
    /// A channel's own level; `None` follows the network again.
    Level(Option<NotifyLevel>),
}

impl NotifyCommand {
    /// The command and the conversation it names, if it is one of these.
    fn of(command: Command) -> Option<(Self, Option<String>)> {
        let (command, conversation) = match command {
            Command::Mute { conversation } => (Self::Mute(true), conversation),
            Command::Unmute { conversation } => (Self::Mute(false), conversation),
            Command::Notify {
                level,
                conversation,
            } => (Self::Level(level.0), conversation),
            _ => return None,
        };
        Some((command, conversation.map(|target| target.0)))
    }
}

/// Applies a notify command to the conversation it names, or to the buffer it was typed in.
pub(in crate::runtime) fn run(
    state: &Arc<Mutex<RuntimeState>>,
    outbound: &mpsc::UnboundedSender<EngineToUi>,
    command_id: String,
    typed_in: BufferId,
    command: Command,
) -> Vec<EngineToUi> {
    let Some((command, conversation)) = NotifyCommand::of(command) else {
        return rejected_command(command_id, EngineMessageKey::CommandRefused);
    };
    let target = {
        let guard = lock(state);
        let Some(running) = guard.network.as_ref() else {
            return rejected_command(command_id, EngineMessageKey::NetworkNotFound);
        };
        let Some(buffer_id) = conversation
            .as_deref()
            .map_or(Some(typed_in), |name| named_buffer(running, name))
        else {
            return rejected_command(command_id, EngineMessageKey::NotifyConversationNotOpen);
        };
        running
            .model
            .name_key(buffer_id)
            .map(|key| (running.model.id(), NotifyConversation::from(key)))
    };
    let Some((network_id, conversation)) = target else {
        return rejected_command(command_id, EngineMessageKey::NotifyConversationRequired);
    };
    let change = match command {
        NotifyCommand::Mute(muted) => NotifyChange::Mute {
            conversation,
            muted,
        },
        NotifyCommand::Level(level) => NotifyChange::ConversationLevel {
            conversation,
            level,
        },
    };
    super::change(state, outbound, command_id, network_id, &change)
}

fn named_buffer(running: &RunningNetwork, name: &str) -> Option<BufferId> {
    let snapshot = running.client.snapshot();
    let rules = snapshot.name_rules()?;
    let key = if snapshot.isupport().is_channel(name) {
        NameKey::Channel(rules.channel(name))
    } else {
        NameKey::Direct(rules.nick(name))
    };
    running.model.buffer_id_for_name(&key)
}

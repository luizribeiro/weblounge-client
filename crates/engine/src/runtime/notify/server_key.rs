//! The account's rules key on the server, through papo's metadata API.

use weblounge_notify_rules::KeyWrite;

const KEY: &str = "weblounge.org/notify";

fn key() -> papo::MetadataKey {
    papo::MetadataKey::new(KEY)
}

/// Whether `changed` reports this account's rules key, from any of its sessions.
pub(super) fn is_own(changed: &papo::event::MetadataChanged, state: &papo::State) -> bool {
    let papo::Subject::User(user) = &changed.subject else {
        return false;
    };
    AsRef::<str>::as_ref(&changed.key) == KEY && user.nick().key() == state.nick().key()
}

/// Whether the server shows `value` to everyone: stock Ergo does, where the owner-only patch
/// doesn't run.
pub(super) fn is_public(value: &papo::MetadataValue) -> bool {
    value.visibility == papo::Visibility::Public
}

/// The value's text, `""` once the key is removed.
pub(super) fn text(value: Option<papo::MetadataValue>) -> String {
    value.map(|value| value.value).unwrap_or_default()
}

/// Subscribes before reading, so a change another session makes in between still arrives. A
/// refused subscription still leaves the value to read.
pub(super) async fn read(
    client: &papo::Client,
) -> Result<Option<papo::MetadataValue>, papo::Error> {
    let metadata = client.metadata();
    _ = metadata.subscribe([key()]).await;
    let own = client.snapshot().nick().clone();
    Ok(metadata.get(own, [key()]).await?.remove(KEY).flatten())
}

/// Stores `write` and returns what the server now holds, `None` once the key is removed.
pub(super) async fn store(
    client: &papo::Client,
    write: &KeyWrite,
) -> Result<Option<papo::MetadataValue>, papo::Error> {
    match write {
        KeyWrite::Set(value) => client.metadata().set(key(), value.clone()).await.map(Some),
        KeyWrite::Delete => remove(client).await.map(|()| None),
    }
}

pub(super) async fn remove(client: &papo::Client) -> Result<(), papo::Error> {
    client.metadata().remove(key()).await
}

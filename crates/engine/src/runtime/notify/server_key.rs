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
    let metadata = client.metadata();
    match write {
        KeyWrite::Set(value) => metadata.set(key(), value.clone()).await.map(Some),
        KeyWrite::Delete => metadata.remove(key()).await.map(|()| None),
    }
}

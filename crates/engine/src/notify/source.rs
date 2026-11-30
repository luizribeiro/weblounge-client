use papo_proto::Advertised;
use weblounge_notify_rules::Level;

/// Our Ergo advertises this once its push path reads the rules key, which it keeps owner-only.
const TOKEN: &str = "weblounge.org/NOTIFY";
const FORMAT_VERSION: &str = "1";

/// Where a network's notification rules are kept (design 41).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Source {
    /// The account's `weblounge.org/notify` metadata key, which the server pushes by.
    Server {
        /// The level the server applies while the key chooses none.
        default: Level,
    },
    /// This device's network settings record, applied only while the app is open.
    Device,
}

impl Source {
    /// Other networks push mentions and direct messages (N3).
    const DEVICE_DEFAULT: Level = Level::Mentions;

    pub(crate) fn detect(state: &papo::State) -> Self {
        let advertised = match state.isupport().get(TOKEN) {
            Advertised::Value(value) => advertised_default(value),
            Advertised::Absent | Advertised::Bare => None,
        };
        match advertised {
            Some(default) if can_store_metadata(state) => Self::Server { default },
            _ => Self::Device,
        }
    }

    pub(crate) const fn default_level(self) -> Level {
        match self {
            Self::Server { default } => default,
            Self::Device => Self::DEVICE_DEFAULT,
        }
    }
}

/// papo sends metadata requests only with a labeled response to match their replies.
fn can_store_metadata(state: &papo::State) -> bool {
    state.supports(papo::Feature::Metadata) && state.supports(papo::Feature::LabeledResponse)
}

/// `1,a`: the key formats the server reads, then its default level.
fn advertised_default(value: &str) -> Option<Level> {
    let (versions, default) = value.rsplit_once(',')?;
    versions
        .split(',')
        .any(|version| version == FORMAT_VERSION)
        .then(|| Level::from_letter(default))
        .flatten()
}

#[cfg(test)]
mod tests {
    use weblounge_notify_rules::Level;

    use super::{Source, advertised_default};

    const METADATA_CAPS: &[&str] = &["batch", "draft/metadata-2", "labeled-response"];

    async fn detect_after(caps: &[&str], isupport: &str) -> Source {
        let (client, _events, mut wire) =
            papo_testing::wire(crate::client_builder("irc://offline.test", "weblounge"));
        wire.register(caps).await;
        wire.server(format!(
            ":offline.test 005 weblounge {isupport} :are supported by this server"
        ))
        .await;
        wire.server(":offline.test PING :isupport-applied").await;
        while !wire.next_sent().await.ends_with("isupport-applied") {}
        Source::detect(&client.snapshot())
    }

    #[test]
    fn the_token_names_its_formats_then_the_default_level() {
        assert_eq!(advertised_default("1,a"), Some(Level::Every));
        assert_eq!(advertised_default("1,n"), Some(Level::Nothing));
        assert_eq!(advertised_default("2,1,m"), Some(Level::Mentions));
    }

    #[test]
    fn a_token_without_format_1_or_a_known_level_is_not_trusted() {
        for value in ["2,a", "1", "a", "1,x", "1,", "1,am", ""] {
            assert_eq!(advertised_default(value), None, "{value:?}");
        }
    }

    #[tokio::test]
    async fn the_token_with_metadata_keeps_the_rules_on_the_server() {
        assert_eq!(
            detect_after(METADATA_CAPS, "weblounge.org/NOTIFY=1,a").await,
            Source::Server {
                default: Level::Every
            }
        );
    }

    #[tokio::test]
    async fn without_the_token_the_rules_stay_on_the_device_with_mentions() {
        let source = detect_after(METADATA_CAPS, "NETWORK=Elsewhere").await;

        assert_eq!(source, Source::Device);
        assert_eq!(source.default_level(), Level::Mentions);
    }

    #[tokio::test]
    async fn the_token_without_metadata_falls_back_to_the_device() {
        assert_eq!(
            detect_after(&["batch", "labeled-response"], "weblounge.org/NOTIFY=1,a").await,
            Source::Device
        );
    }
}

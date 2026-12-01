use super::{Runtime, joined_room_runtime_with, lock};
use crate::{
    EngineMessageKey, EngineRequest, EngineRequestEnvelope, EngineToUi, NetworkId, OpenRow,
    OpenScope, PeerPresence, state::DirectAvailability,
};

fn search(runtime: &Runtime, query: &str, scope: OpenScope) -> Vec<EngineToUi> {
    runtime.request(EngineRequestEnvelope {
        id: format!("search {query}"),
        request: EngineRequest::SearchOpen {
            network_id: NetworkId(1),
            query: query.into(),
            scope,
        },
    })
}

fn rows(runtime: &Runtime, query: &str) -> Vec<OpenRow> {
    match &search(runtime, query, OpenScope::Panel)[..] {
        [
            EngineToUi::OpenResults {
                query: echoed,
                rows,
                ..
            },
            EngineToUi::CommandResult { .. },
        ] if echoed == query => rows.clone(),
        other => panic!("expected open results, got {other:?}"),
    }
}

fn person(nick: &str, presence: Option<PeerPresence>) -> OpenRow {
    OpenRow::Person {
        nick: nick.into(),
        presence,
        bot: false,
    }
}

#[tokio::test]
async fn past_dms_come_before_members_and_the_own_nick_is_never_offered() {
    let (runtime, _receiver, _wire, _room) =
        joined_room_runtime_with(&["nico!n@host", "mel!m@host"]).await;
    {
        let mut state = lock(&runtime.state);
        let running = state.network.as_mut().expect("network remains active");
        let snapshot = running.client.snapshot();
        let zed = snapshot
            .name_rules()
            .expect("registration taught the name rules")
            .nick("zed");
        running
            .model
            .open_direct(zed, DirectAvailability::Pending, &snapshot);
    }

    assert_eq!(
        rows(&runtime, ""),
        [
            person("zed", None),
            person("mel", None),
            person("nico", None)
        ]
    );
    assert_eq!(rows(&runtime, "NI"), [person("nico", None)]);
}

#[tokio::test]
async fn a_joined_channel_appears_only_for_a_query_and_opens_its_buffer() {
    let (runtime, _receiver, _wire, room) = joined_room_runtime_with(&[]).await;

    assert!(rows(&runtime, "").is_empty());
    assert_eq!(
        rows(&runtime, "roo"),
        [OpenRow::Joined {
            name: "#room".into(),
            topic: None,
            buffer_id: room,
        }]
    );
    assert_eq!(
        rows(&runtime, "#garden"),
        [OpenRow::NewChannel {
            name: "#garden".into()
        }]
    );
}

#[tokio::test]
async fn another_network_is_refused() {
    let (runtime, _receiver, _wire, _room) = joined_room_runtime_with(&[]).await;

    let answer = runtime.request(EngineRequestEnvelope {
        id: "elsewhere".into(),
        request: EngineRequest::SearchOpen {
            network_id: NetworkId(9),
            query: "nico".into(),
            scope: OpenScope::Panel,
        },
    });

    assert!(matches!(
        &answer[..],
        [EngineToUi::CommandRejected {
            message_key: EngineMessageKey::NetworkNotFound,
            ..
        }]
    ));
}

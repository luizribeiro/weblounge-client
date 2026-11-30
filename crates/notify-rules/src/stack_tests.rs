use serde::Deserialize;

use super::{QUIET_SPELL, Stream, sounds};

const STACKING_FIXTURE: &str = include_str!("../../../fixtures/notify/stacking.json");

#[derive(Deserialize)]
struct Fixture {
    version: u32,
    quiet_spell_ms: u128,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    name: String,
    stream: String,
    line_ms: u64,
    shown_chatter_ms: Option<u64>,
    sounds: bool,
}

fn fixture() -> Fixture {
    serde_json::from_str(STACKING_FIXTURE).expect("the stacking fixture parses")
}

fn stream_named(name: &str) -> Stream {
    [Stream::Chatter, Stream::Alert]
        .into_iter()
        .find(|stream| stream.as_str() == name)
        .expect("a known stream")
}

#[test]
fn the_quiet_spell_is_the_fixtures() {
    let fixture = fixture();
    assert_eq!(fixture.version, 1);
    assert_eq!(QUIET_SPELL.as_millis(), fixture.quiet_spell_ms);
}

#[test]
fn every_fixture_case_sounds_as_expected() {
    for case in fixture().cases {
        assert_eq!(
            sounds(
                stream_named(&case.stream),
                case.line_ms,
                case.shown_chatter_ms
            ),
            case.sounds,
            "{}",
            case.name
        );
    }
}

#[test]
fn a_busy_channel_sounds_once_per_quiet_spell() {
    let start = 1_764_500_000_000;
    let minute = 60_000;
    let lines = [0, 1, 2, 4, 9, 10, 20].map(|minutes| start + minutes * minute);
    let mut shown = None;
    let sounded: Vec<bool> = lines
        .iter()
        .map(|&line| {
            let sounds = sounds(Stream::Chatter, line, shown);
            shown = Some(line);
            sounds
        })
        .collect();
    assert_eq!(sounded, [true, false, false, false, true, false, true]);
}

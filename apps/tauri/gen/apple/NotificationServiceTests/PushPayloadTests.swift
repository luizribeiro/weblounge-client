import XCTest

final class PushPayloadTests: XCTestCase {
  func testAddsTheCountLineOnlyForSeveralMessages() {
    XCTAssertEqual(
      PushPayload.countedBody("lunch?", count: 3, newMessages: "· {count} new messages"),
      "lunch?\n· 3 new messages")
    XCTAssertEqual(
      PushPayload.countedBody("lunch?", count: 1, newMessages: "· {count} new messages"), "lunch?")
  }

  func testChatterSoundsOnlyAQuietSpellAfterTheShownChatter() {
    let shown: UInt64 = 1_764_500_000_000
    let minute: UInt64 = 60_000

    XCTAssertTrue(PushPayload.chatterSounds(lineMs: shown, shownMs: nil))
    XCTAssertFalse(PushPayload.chatterSounds(lineMs: shown + 4 * minute, shownMs: shown))
    XCTAssertTrue(PushPayload.chatterSounds(lineMs: shown + 5 * minute, shownMs: shown))
  }
}

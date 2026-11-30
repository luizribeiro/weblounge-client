import { describe, expect, it } from "vitest";
import {
  conversationLevelLabel,
  NOTIFY_LEVELS,
  networkLevelLabel,
} from "./notify-levels";

describe("notify levels", () => {
  it("lists the levels from most to least", () => {
    expect(NOTIFY_LEVELS).toEqual(["every", "mentions", "nothing"]);
  });

  it("names a conversation's level or its mute", () => {
    expect(
      [...NOTIFY_LEVELS, "muted" as const].map(conversationLevelLabel),
    ).toEqual(["Every message", "Mentions only", "Nothing", "Muted"]);
  });

  it("names a network's Mentions level with DMs, briefly when asked", () => {
    expect(NOTIFY_LEVELS.map((level) => networkLevelLabel(level))).toEqual([
      "Every message",
      "Mentions & DMs",
      "Nothing",
    ]);
    expect(networkLevelLabel("mentions", true)).toBe("Mentions");
    expect(networkLevelLabel("every", true)).toBe("Every message");
  });
});

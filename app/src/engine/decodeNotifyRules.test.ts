import { describe, expect, it } from "vitest";
import { decodeConversationNotify } from "./decodeNotifyRules";

describe("decodeConversationNotify", () => {
  it("accepts a conversation's rule with or without its own level", () => {
    for (const notify of [
      { effective: "every", set: "every", muted: false },
      { effective: "mentions", set: null, muted: true },
    ]) {
      expect(decodeConversationNotify(notify)).toEqual(notify);
    }
  });

  it("rejects malformed rules", () => {
    for (const value of [
      null,
      { effective: "all", set: null, muted: false },
      { effective: "every", muted: false },
      { effective: "every", set: "some", muted: false },
      { effective: "every", set: null, muted: "yes" },
    ]) {
      expect(decodeConversationNotify(value)).toBeUndefined();
    }
  });
});

import { describe, expect, it } from "vitest";
import { chatSwipeActions } from "./chat-actions";

describe("phone chat-row swipe actions", () => {
  it("offers Read and Leave on a channel", () => {
    expect(chatSwipeActions({ kind: "channel" })).toEqual(["read", "leave"]);
  });

  it("offers Read and Close on a direct message", () => {
    expect(chatSwipeActions({ kind: "direct" })).toEqual(["read", "close"]);
  });
});

import { describe, expect, it } from "vitest";
import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import { chatSheetActions, chatSwipeActions } from "./chat-actions";

const following: ConversationNotify = {
  conversation: { kind: "channel", name: "#test" },
  effective: "every",
  set: null,
  network: "every",
  muted: false,
};
const muted: ConversationNotify = { ...following, muted: true };

describe("phone chat-row swipe actions", () => {
  it("offers Read, Mute and Leave on a channel", () => {
    expect(chatSwipeActions({ kind: "channel", notify: following })).toEqual([
      "read",
      "mute",
      "leave",
    ]);
  });

  it("offers Read, Mute and Close on a direct message", () => {
    expect(chatSwipeActions({ kind: "direct", notify: following })).toEqual([
      "read",
      "mute",
      "close",
    ]);
  });

  it("offers Unmute on a muted row", () => {
    expect(chatSwipeActions({ kind: "channel", notify: muted })).toEqual([
      "read",
      "unmute",
      "leave",
    ]);
    expect(chatSwipeActions({ kind: "direct", notify: muted })).toEqual([
      "read",
      "unmute",
      "close",
    ]);
  });

  it("leaves Mute out until the network's rules load", () => {
    expect(chatSwipeActions({ kind: "channel" })).toEqual(["read", "leave"]);
  });
});

describe("phone chat-row long-press sheet", () => {
  it("lists Notifications before Leave on a channel", () => {
    expect(chatSheetActions({ kind: "channel", notify: following })).toEqual([
      "read",
      "mute",
      "notifications",
      "leave",
    ]);
    expect(chatSheetActions({ kind: "channel", notify: muted })).toEqual([
      "read",
      "unmute",
      "notifications",
      "leave",
    ]);
  });

  it("gives a direct message only Mute", () => {
    expect(chatSheetActions({ kind: "direct", notify: muted })).toEqual([
      "read",
      "unmute",
      "close",
    ]);
  });

  it("leaves the notify items out until the network's rules load", () => {
    expect(chatSheetActions({ kind: "channel" })).toEqual(["read", "leave"]);
  });
});

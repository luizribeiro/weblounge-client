import { describe, expect, it } from "vitest";
import {
  decodeConversationNotify,
  decodeNotifyRules,
} from "./decodeNotifyRules";

describe("decodeConversationNotify", () => {
  const ops = { kind: "channel", name: "#ops" };
  const bender = { kind: "direct", nick: "bender" };

  it("accepts a conversation's rule with or without its own level", () => {
    for (const notify of [
      {
        conversation: ops,
        effective: "every",
        set: "every",
        network: "nothing",
        muted: false,
      },
      {
        conversation: bender,
        effective: "mentions",
        set: null,
        network: "mentions",
        muted: true,
      },
    ]) {
      expect(decodeConversationNotify(notify)).toEqual(notify);
    }
  });

  it("rejects malformed rules", () => {
    const valid = {
      conversation: ops,
      effective: "every",
      set: null,
      network: "every",
      muted: false,
    };
    for (const value of [
      null,
      { ...valid, effective: "all" },
      { ...valid, set: undefined },
      { ...valid, set: "some" },
      { ...valid, network: undefined },
      { ...valid, muted: "yes" },
      { ...valid, conversation: undefined },
      { ...valid, conversation: { kind: "channel", nick: "#ops" } },
    ]) {
      expect(decodeConversationNotify(value)).toBeUndefined();
    }
  });
});

describe("decodeNotifyRules", () => {
  const rules = {
    source: "server",
    default: "every",
    level: "mentions",
    save: { state: "saved" },
    exceptions: [
      {
        conversation: { kind: "channel", name: "#ops" },
        level: "nothing",
        muted: false,
      },
      {
        conversation: { kind: "direct", nick: "bender" },
        level: null,
        muted: true,
      },
    ],
  };

  it("accepts a network's rules in every save state", () => {
    for (const save of [
      { state: "saved" },
      { state: "saving" },
      { state: "failed", message_key: "engine.offline" },
      { state: "full" },
      { state: "newer_format" },
    ]) {
      expect(decodeNotifyRules({ ...rules, save })).toEqual({ ...rules, save });
    }
    expect(
      decodeNotifyRules({ ...rules, source: "device", level: null }),
    ).toEqual({ ...rules, source: "device", level: null });
  });

  it("rejects malformed rules", () => {
    for (const value of [
      null,
      { ...rules, source: "cloud" },
      { ...rules, default: "all" },
      { ...rules, save: { state: "failed", message_key: "nope" } },
      { ...rules, save: { state: "lost" } },
      {
        ...rules,
        exceptions: [{ conversation: { kind: "channel" }, muted: true }],
      },
      { ...rules, exceptions: undefined },
    ]) {
      expect(decodeNotifyRules(value)).toBeUndefined();
    }
  });
});

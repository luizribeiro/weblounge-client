import { describe, expect, it } from "vitest";
import type { BufferProjection } from "../../engine/protocol";
import {
  mutedBender,
  mutedRandom,
  networkNotify,
  notifyRules,
  opsOnMentions,
} from "../../features/settings/notify-rules-fixture";
import { type NotifySubject, notifySubject, pickChange } from "./notify-picker";

const ops: BufferProjection = {
  id: 7,
  network_id: 1,
  sync_state: "synced",
  kind: "channel",
  title: "#Ops",
  draft_key: "ops",
  topic: null,
  unread: 0,
  mentions: 0,
  notify: {
    conversation: { kind: "channel", name: "#ops" },
    effective: "mentions",
    set: "mentions",
    network: "every",
    muted: false,
  },
};

const networks = [
  networkNotify({
    rules: notifyRules({
      level: "nothing",
      source: "device",
      exceptions: [opsOnMentions, mutedRandom, mutedBender],
    }),
  }),
];

const openOps: NotifySubject = {
  networkId: 1,
  kind: "channel",
  title: "#Ops",
  level: "mentions",
  muted: false,
  networkLevel: "nothing",
  source: "device",
  conversation: { kind: "channel", name: "#ops" },
};

describe("notifySubject", () => {
  it("reads an open conversation from its buffer", () => {
    expect(
      notifySubject({ kind: "buffer", bufferId: 7 }, [ops], networks),
    ).toEqual(openOps);
  });

  it("finds an exception's conversation when it is open here", () => {
    expect(
      notifySubject(
        {
          kind: "exception",
          networkId: 1,
          conversation: opsOnMentions.conversation,
        },
        [ops],
        networks,
      ),
    ).toEqual(openOps);
    const bracketed = { ...ops, title: "#[Ops]" };
    expect(
      notifySubject(
        {
          kind: "exception",
          networkId: 1,
          conversation: { kind: "channel", name: "#{ops}" },
        },
        [bracketed],
        networks,
      )?.title,
    ).toBe("#[Ops]");
  });

  it("reads a closed conversation's exception by name", () => {
    expect(
      notifySubject(
        {
          kind: "exception",
          networkId: 1,
          conversation: mutedBender.conversation,
        },
        [ops],
        networks,
      ),
    ).toEqual({
      networkId: 1,
      kind: "direct",
      title: "bender",
      level: null,
      muted: true,
      networkLevel: "nothing",
      source: "device",
      conversation: mutedBender.conversation,
    });
  });

  it("shows a reset closed conversation as following its network", () => {
    const reset = [networkNotify({ rules: notifyRules() })];
    expect(
      notifySubject(
        {
          kind: "exception",
          networkId: 1,
          conversation: mutedBender.conversation,
        },
        [],
        reset,
      ),
    ).toMatchObject({ level: null, muted: false, networkLevel: "every" });
  });

  it("has nothing to show before the network's rules load or once the buffer goes", () => {
    const { notify: _, ...unruled } = ops;
    expect(
      notifySubject({ kind: "buffer", bufferId: 7 }, [unruled], networks),
    ).toBeUndefined();
    expect(
      notifySubject({ kind: "buffer", bufferId: 7 }, [], networks),
    ).toBeUndefined();
    expect(
      notifySubject({ kind: "buffer", bufferId: 7 }, [ops], []),
    ).toBeUndefined();
  });
});

describe("pickChange", () => {
  it("names the conversation, open here or not", () => {
    expect(pickChange(openOps, { kind: "level", level: null })).toEqual({
      kind: "conversation_level",
      conversation: { kind: "channel", name: "#ops" },
      level: null,
    });
    const bender = { kind: "direct", nick: "bender" } as const;
    expect(
      pickChange(
        { ...openOps, kind: "direct", conversation: bender },
        { kind: "mute", muted: true },
      ),
    ).toEqual({ kind: "mute", conversation: bender, muted: true });
  });
});

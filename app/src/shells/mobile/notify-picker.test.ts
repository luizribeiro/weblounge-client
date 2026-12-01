import { describe, expect, it } from "vitest";
import type { BufferProjection } from "../../engine/protocol";
import {
  mutedBender,
  mutedRandom,
  networkNotify,
  notifyRules,
  opsOnMentions,
} from "../../features/settings/notify-rules-fixture";
import {
  bufferTarget,
  type NotifySubject,
  notifySubject,
  pickChange,
} from "./notify-picker";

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
    conversation: opsOnMentions.conversation,
    effective: "mentions",
    set: "mentions",
    network: "nothing",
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
  conversation: opsOnMentions.conversation,
};

describe("bufferTarget", () => {
  it("names a buffer's conversation once its network's rules load", () => {
    expect(bufferTarget(ops)).toEqual({
      networkId: 1,
      conversation: opsOnMentions.conversation,
    });
    const { notify: _, ...unruled } = ops;
    expect(bufferTarget(unruled)).toBeUndefined();
  });
});

describe("notifySubject", () => {
  it("reads a conversation's exception and takes an open buffer's title", () => {
    expect(
      notifySubject(
        { networkId: 1, conversation: opsOnMentions.conversation },
        [ops],
        networks,
      ),
    ).toEqual(openOps);
  });

  it("names a closed conversation as the rules do", () => {
    expect(
      notifySubject(
        { networkId: 1, conversation: mutedBender.conversation },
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

  it("shows a conversation the rules don't list as following its network", () => {
    expect(
      notifySubject(
        { networkId: 1, conversation: mutedBender.conversation },
        [],
        [networkNotify({ rules: notifyRules() })],
      ),
    ).toMatchObject({ level: null, muted: false, networkLevel: "every" });
  });

  it("has nothing to show before the network's rules load", () => {
    expect(
      notifySubject(
        { networkId: 1, conversation: opsOnMentions.conversation },
        [ops],
        [],
      ),
    ).toBeUndefined();
  });
});

describe("pickChange", () => {
  it("names the conversation, open here or not", () => {
    expect(pickChange(openOps, { kind: "level", level: null })).toEqual({
      kind: "conversation_level",
      conversation: opsOnMentions.conversation,
      level: null,
    });
    expect(
      pickChange(
        { ...openOps, kind: "direct", conversation: mutedBender.conversation },
        { kind: "mute", muted: false },
      ),
    ).toEqual({
      kind: "mute",
      conversation: mutedBender.conversation,
      muted: false,
    });
  });
});

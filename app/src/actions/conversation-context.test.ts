import { describe, expect, it } from "vitest";
import type { ConversationNotify } from "../engine/generated/ConversationNotify";
import type { BufferProjection, NetworkProjection } from "../engine/protocol";
import { conversationContext, targetContext } from "./conversation-context";

const muted: ConversationNotify = {
  conversation: { kind: "channel", name: "#test" },
  effective: "every",
  set: null,
  network: "every",
  muted: true,
};

const random: BufferProjection = {
  id: 7,
  network_id: 2,
  sync_state: "synced",
  kind: "channel",
  title: "#random",
  draft_key: "test:#random",
  topic: null,
  unread: 3,
  mentions: 0,
  notify: muted,
};

const network: NetworkProjection = {
  id: 2,
  label: "weblounge.org",
  nickname: "luiz",
  state: "online",
};

describe("conversationContext", () => {
  it("names the conversation and carries its rule", () => {
    expect(conversationContext(random)).toEqual({
      currentTitle: "#random",
      currentNotify: muted,
    });
  });

  it("has no rule until the network's rules load", () => {
    const { notify: _, ...unknown } = random;
    expect(conversationContext(unknown)).toEqual({
      currentNotify: undefined,
      currentTitle: "#random",
    });
    expect(conversationContext(undefined)).toEqual({});
  });
});

describe("targetContext", () => {
  const base = {
    bufferCount: 4,
    currentBufferKind: "direct",
    currentNotify: { ...muted, muted: false },
    currentTitle: "bender",
    listActive: true,
  } as const;

  it("aims an action at the target rather than the focused conversation", () => {
    expect(targetContext(base, random, [network])).toEqual({
      bufferCount: 4,
      connected: true,
      currentBufferKind: "channel",
      currentNotify: muted,
      currentTitle: "#random",
      listActive: true,
      targetBufferId: 7,
      targetNetworkId: 2,
      targetUnread: true,
    });
  });

  it("never takes the focused conversation's rule for a target's unknown one", () => {
    const { notify: _, ...unknown } = random;
    expect(
      targetContext(base, unknown, [network]).currentNotify,
    ).toBeUndefined();
  });

  it("says when the target's network is not online", () => {
    expect(
      targetContext(base, { ...random, unread: 0 }, [
        { ...network, state: "connecting" },
      ]),
    ).toMatchObject({ connected: false, targetUnread: false });
  });
});

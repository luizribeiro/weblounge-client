import { describe, expect, it, vi } from "vitest";
import { ActionRegistry } from "../../actions/action-registry";
import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import { BellIcon } from "../../ui/icons/BellIcon";
import { BellOffIcon } from "../../ui/icons/BellOffIcon";
import { bellView, levelSection, muteItems } from "./notify-menu";

const following: ConversationNotify = {
  conversation: { kind: "channel", name: "#test" },
  effective: "every",
  set: null,
  network: "every",
  muted: false,
};

function setup() {
  const handlers = {
    "notify.mute": vi.fn(),
    "notify.set-level": vi.fn(),
    "notify.unmute": vi.fn(),
  };
  return { handlers, registry: new ActionRegistry(handlers, "other") };
}

const channel = {
  bufferCount: 2,
  currentBufferKind: "channel",
  currentNotify: following,
  currentTitle: "#ops",
  listActive: false,
  targetBufferId: 9,
} as const;

describe("levelSection", () => {
  it("offers a channel's choices and sets the one chosen on that channel", () => {
    const { handlers, registry } = setup();
    const section = levelSection(registry, channel, "Notify me about");

    expect(section.label).toBe("Notify me about");
    expect(section.items.map(({ label }) => label)).toEqual([
      "Default",
      "Every message",
      "Mentions only",
      "Nothing",
    ]);
    section.items[2]?.onSelect();
    expect(handlers["notify.set-level"]).toHaveBeenCalledWith(
      expect.objectContaining({ notifyLevel: "mentions", targetBufferId: 9 }),
    );
  });

  it("offers no choices for a direct message or before the rules load", () => {
    const { registry } = setup();

    expect(
      levelSection(registry, { ...channel, currentBufferKind: "direct" }, "")
        .items,
    ).toEqual([]);
    expect(
      levelSection(registry, { ...channel, currentNotify: undefined }, "")
        .items,
    ).toEqual([]);
  });
});

describe("bellView", () => {
  it("offers a channel's choices named after it, then Mute", () => {
    const { registry } = setup();
    const view = bellView(registry, {
      ...channel,
      currentNotify: { ...following, effective: "mentions", set: "mentions" },
    });

    expect(view?.state).toBe("mentions");
    expect(view?.menuLabel).toBe("Notifications for #ops");
    expect(
      view
        ?.sections()
        .map(({ label, items }) => [label, items.map((item) => item.label)]),
    ).toEqual([
      [
        "Notify me about",
        ["Default", "Every message", "Mentions only", "Nothing"],
      ],
      [undefined, ["Mute"]],
    ]);
  });

  it("offers a direct message only Mute or Unmute", () => {
    const { registry } = setup();
    const view = bellView(registry, {
      ...channel,
      currentBufferKind: "direct",
      currentNotify: { ...following, muted: true },
      currentTitle: "bender",
    });

    expect(view?.state).toBe("muted");
    expect(
      view?.sections().flatMap(({ items }) => items.map(({ label }) => label)),
    ).toEqual(["Unmute"]);
  });

  it("has no bell for a server buffer or before the rules load", () => {
    const { registry } = setup();

    expect(
      bellView(registry, { ...channel, currentBufferKind: "server" }),
    ).toBeUndefined();
    expect(
      bellView(registry, { ...channel, currentNotify: undefined }),
    ).toBeUndefined();
  });
});

describe("muteItems", () => {
  it("offers Mute with a crossed-out bell while not muted", () => {
    const { handlers, registry } = setup();
    const [mute] = muteItems(registry, channel);

    expect(mute).toMatchObject({ label: "Mute", Icon: BellOffIcon });
    mute?.onSelect();
    expect(handlers["notify.mute"]).toHaveBeenCalledWith(
      expect.objectContaining({ targetBufferId: 9 }),
    );
  });

  it("offers Unmute with a bell once muted, in a direct message too", () => {
    const { handlers, registry } = setup();
    const [unmute] = muteItems(registry, {
      ...channel,
      currentBufferKind: "direct",
      currentNotify: { ...following, muted: true },
    });

    expect(unmute).toMatchObject({ label: "Unmute", Icon: BellIcon });
    unmute?.onSelect();
    expect(handlers["notify.unmute"]).toHaveBeenCalledOnce();
  });

  it("offers nothing before the rules load or in a server buffer", () => {
    const { registry } = setup();

    expect(
      muteItems(registry, { ...channel, currentNotify: undefined }),
    ).toEqual([]);
    expect(
      muteItems(registry, { ...channel, currentBufferKind: "server" }),
    ).toEqual([]);
  });
});

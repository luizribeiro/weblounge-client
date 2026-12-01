import { describe, expect, it, vi } from "vitest";
import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import {
  bellLabel,
  levelMenuItems,
  notifyMark,
  notifyState,
} from "./notify-presentation";

const following: ConversationNotify = {
  conversation: { kind: "channel", name: "#test" },
  effective: "every",
  set: null,
  network: "every",
  muted: false,
};

describe("notifyState", () => {
  it.each([
    [{ ...following }, "every"],
    [{ ...following, effective: "mentions", set: "mentions" }, "mentions"],
    [{ ...following, effective: "nothing", network: "nothing" }, "nothing"],
    [
      { ...following, effective: "mentions", set: "mentions", muted: true },
      "muted",
    ],
  ] as const)("shows a channel's %o as %s", (notify, state) => {
    expect(notifyState({ kind: "channel", notify })).toBe(state);
  });

  it.each([
    [{ ...following, effective: "mentions", network: "mentions" }, "every"],
    [{ ...following, effective: "nothing", network: "nothing" }, "nothing"],
    [{ ...following, muted: true }, "muted"],
  ] as const)("shows a direct message's %o as %s", (notify, state) => {
    expect(notifyState({ kind: "direct", notify })).toBe(state);
  });

  it("labels the bell by the state", () => {
    expect(bellLabel("mentions")).toBe("Notifications: Mentions only");
    expect(bellLabel("muted")).toBe("Notifications: Muted");
    expect(bellLabel("every")).toBe("Notifications: Every message");
  });
});

describe("notifyMark", () => {
  it("marks a muted row, even one on its own level", () => {
    expect(
      notifyMark({ notify: { ...following, set: "mentions", muted: true } }),
    ).toBe("muted");
  });

  it("marks a channel set to Mentions only", () => {
    expect(
      notifyMark({
        notify: { ...following, effective: "mentions", set: "mentions" },
      }),
    ).toBe("mentions");
  });

  it("leaves rows that follow their network, or have no rules yet, plain", () => {
    expect(
      notifyMark({
        notify: { ...following, effective: "mentions", network: "mentions" },
      }),
    ).toBeUndefined();
    expect(
      notifyMark({
        notify: { ...following, effective: "every", set: "every" },
      }),
    ).toBeUndefined();
    expect(notifyMark({})).toBeUndefined();
  });
});

describe("levelMenuItems", () => {
  it("checks Default, naming the network's level, when the channel has none", () => {
    const items = levelMenuItems(
      { ...following, network: "mentions" },
      vi.fn(),
    );

    expect(
      items.map(({ label, detail, checked }) => ({ label, detail, checked })),
    ).toEqual([
      { label: "Default", detail: "Mentions & DMs", checked: true },
      { label: "Every message", detail: undefined, checked: false },
      { label: "Mentions only", detail: undefined, checked: false },
      { label: "Nothing", detail: undefined, checked: false },
    ]);
  });

  it("checks the channel's own level and chooses the one selected", () => {
    const choose = vi.fn();
    const items = levelMenuItems(
      { ...following, effective: "nothing", set: "nothing" },
      choose,
    );

    expect(
      items.filter((item) => item.checked).map(({ label }) => label),
    ).toEqual(["Nothing"]);
    items[0]?.onSelect();
    items[2]?.onSelect();
    expect(choose.mock.calls).toEqual([["default"], ["mentions"]]);
  });
});

import { describe, expect, it } from "vitest";
import {
  modePrefix,
  modeQuery,
  omnibarMode,
  openRequest,
  paletteActions,
  paletteSuffix,
  sameOpenRequest,
} from "./command-palette-model";

const actions = [
  {
    id: "members.toggle" as const,
    title: "Toggle member list",
    group: "View" as const,
  },
  {
    id: "buffer.next" as const,
    title: "Next buffer",
    group: "Navigation" as const,
  },
  {
    id: "sidebar.toggle" as const,
    title: "Toggle channel list",
    group: "View" as const,
  },
];

describe("command palette model", () => {
  it("names an action's group unless it is the default Commands group", () => {
    expect(
      paletteSuffix({ id: "buffer.next", title: "Next", group: "Navigation" }),
    ).toBe("Navigation");
    expect(
      paletteSuffix({ id: "command.part", title: "Leave", group: "Commands" }),
    ).toBeUndefined();
  });

  it("switches modes only while the first character is greater-than", () => {
    expect(omnibarMode(">tog")).toBe("commands");
    expect(modeQuery("> tog")).toBe("tog");
    expect(omnibarMode("tog")).toBe("buffers");
    expect(omnibarMode(" >tog")).toBe("buffers");
  });

  it("opens conversations while the first character is plus", () => {
    expect(omnibarMode("+")).toBe("open");
    expect(modeQuery("+ #rust ")).toBe("#rust");
    expect(omnibarMode("+>carol")).toBe("open");
    expect(omnibarMode(">+carol")).toBe("commands");
    expect(omnibarMode(" +carol")).toBe("buffers");
    expect(modeQuery(" carol ")).toBe("carol");
  });

  it.each(["buffers", "commands", "open"] as const)(
    "enters %s mode by typing its prefix",
    (mode) => {
      expect(omnibarMode(modePrefix(mode))).toBe(mode);
    },
  );

  it("asks for open-panel rows in open mode, even with nothing typed", () => {
    expect(openRequest("+", 3)).toEqual({ query: "", scope: "panel" });
    expect(openRequest("+ #rust", 0)).toEqual({
      query: "#rust",
      scope: "panel",
    });
  });

  it("falls through to switcher rows only when no open conversation matches", () => {
    expect(openRequest("carol", 0)).toEqual({
      query: "carol",
      scope: "switcher",
    });
    expect(openRequest("carol", 1)).toBeUndefined();
    expect(openRequest("  ", 0)).toBeUndefined();
    expect(openRequest(">carol", 0)).toBeUndefined();
  });

  it("compares open requests by query and scope", () => {
    expect(
      sameOpenRequest(openRequest("+ca", 0), { query: "ca", scope: "panel" }),
    ).toBe(true);
    expect(sameOpenRequest(openRequest("+ca", 0), openRequest("ca", 0))).toBe(
      false,
    );
    expect(sameOpenRequest(undefined, undefined)).toBe(true);
  });

  it("filters fuzzy matches and uses action recency to break ties", () => {
    expect(paletteActions(actions, [], "member").map(({ id }) => id)).toEqual([
      "members.toggle",
    ]);
    expect(
      paletteActions(
        actions,
        ["sidebar.toggle", "members.toggle"],
        "toggle",
      ).map(({ id }) => id),
    ).toEqual(["sidebar.toggle", "members.toggle"]);
  });
});

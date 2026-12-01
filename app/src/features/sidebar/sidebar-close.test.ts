import { describe, expect, it } from "vitest";
import type { ActionEntry } from "../../actions/action-registry";
import type { CommandSpec } from "../../engine/protocol";
import { closesDirect, focusAfterClose, leaveEntry } from "./sidebar-close";

describe("focusAfterClose", () => {
  it("moves to the row below", () => {
    expect(focusAfterClose([1, 2, 3], 2)).toBe(3);
  });

  it("moves above when the last row closes", () => {
    expect(focusAfterClose([1, 2, 3], 3)).toBe(2);
  });

  it("leaves no target after the only row closes", () => {
    expect(focusAfterClose([2], 2)).toBeUndefined();
  });
});

describe("closesDirect", () => {
  it.each(["/close", "/wc", "/CLOSE  "])("closes a direct with %j", (input) => {
    expect(closesDirect({ kind: "direct" }, input)).toBe(true);
  });

  it("leaves other input and other buffers to the engine", () => {
    expect(closesDirect({ kind: "direct" }, "/close now")).toBe(false);
    expect(closesDirect({ kind: "direct" }, "close")).toBe(false);
    expect(closesDirect({ kind: "channel" }, "/close")).toBe(false);
  });
});

describe("leaveEntry", () => {
  const entry = (name: string): ActionEntry => ({
    id: `command.${name}`,
    title: name,
    command: { name } as CommandSpec,
  });
  const context = { bufferCount: 2, listActive: true };

  it("finds Leave among a channel's menu entries", () => {
    const menu = [entry("topic"), entry("close"), entry("part")];

    expect(leaveEntry({ channelMenu: () => menu }, context)?.id).toBe(
      "command.part",
    );
  });

  it("finds nothing when the channel cannot be left", () => {
    const menu = [entry("topic"), entry("close")];

    expect(leaveEntry({ channelMenu: () => menu }, context)).toBeUndefined();
  });
});

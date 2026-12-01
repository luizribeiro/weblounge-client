import { describe, expect, it } from "vitest";
import type { ActionEntry } from "../../actions/action-registry";
import { type CloseCurrentState, closeCurrentStep } from "./close-current";

const lounge = { id: 2, kind: "channel" as const, title: "#lounge" };
const mel = { id: 3, kind: "direct" as const, title: "mel" };
const leave: ActionEntry = { id: "command.part", title: "Leave channel" };
const channelInView: CloseCurrentState<typeof lounge | typeof mel> = {
  settingsOpen: false,
  switcherOpen: false,
  otherModalOpen: false,
  buffer: lounge,
  leave,
};

describe("closeCurrentStep", () => {
  it("closes a DM at once", () => {
    expect(closeCurrentStep({ ...channelInView, buffer: mel })).toEqual({
      kind: "close-direct",
      buffer: mel,
    });
  });

  it("asks before leaving a joined channel", () => {
    expect(closeCurrentStep(channelInView)).toEqual({
      kind: "leave-channel",
      buffer: lounge,
      leave,
    });
  });

  it("hides the window when the channel cannot be left", () => {
    expect(closeCurrentStep({ ...channelInView, leave: undefined })).toEqual({
      kind: "hide-window",
    });
  });

  it("hides the window from a server row or with nothing open", () => {
    const server = { id: 1, kind: "server" as const, title: "Libera" };
    expect(closeCurrentStep({ ...channelInView, buffer: server })).toEqual({
      kind: "hide-window",
    });
    expect(closeCurrentStep({ ...channelInView, buffer: undefined })).toEqual({
      kind: "hide-window",
    });
  });

  it("dismisses Settings or the switcher before touching the conversation", () => {
    expect(closeCurrentStep({ ...channelInView, settingsOpen: true })).toEqual({
      kind: "dismiss-settings",
    });
    expect(closeCurrentStep({ ...channelInView, switcherOpen: true })).toEqual({
      kind: "dismiss-switcher",
    });
  });

  it("does nothing while another dialog, such as a Leave confirm, is open", () => {
    expect(
      closeCurrentStep({ ...channelInView, otherModalOpen: true }),
    ).toEqual({ kind: "ignore" });
  });
});

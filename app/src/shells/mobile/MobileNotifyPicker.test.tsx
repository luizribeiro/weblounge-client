import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import type { NotifyRules } from "../../engine/generated/NotifyRules";
import type { BufferProjection } from "../../engine/protocol";
import {
  mutedBender,
  networkNotify,
  notifyRules,
} from "../../features/settings/notify-rules-fixture";
import type { NotifyRefusal } from "../../features/settings/notify-settings";
import { MobileNotifyPicker } from "./MobileNotifyPicker";
import type { NotifyTarget } from "./notify-picker";

const ops: BufferProjection = {
  id: 7,
  network_id: 1,
  sync_state: "synced",
  kind: "channel",
  title: "#ops",
  draft_key: "ops",
  topic: null,
  unread: 0,
  mentions: 0,
  notify: {
    conversation: { kind: "channel", name: "#ops" },
    effective: "every",
    set: null,
    network: "every",
    muted: false,
  },
};

const bender: BufferProjection = {
  ...ops,
  id: 8,
  kind: "direct",
  title: "bender",
  notify: {
    conversation: { kind: "direct", nick: "bender" },
    effective: "every",
    set: null,
    network: "every",
    muted: true,
  },
};

function setup(
  target: NotifyTarget,
  options: {
    readonly buffers?: readonly BufferProjection[];
    readonly rules?: NotifyRules;
    readonly refusal?: NotifyRefusal;
  } = {},
) {
  const onChange = vi.fn(async () => undefined);
  const [rules, setRules] = createSignal(options.rules ?? notifyRules());
  render(() => (
    <MobileNotifyPicker
      buffers={options.buffers ?? [ops, bender]}
      notify={{
        networks: [networkNotify({ rules: rules(), refusal: options.refusal })],
        onChange,
      }}
      onBack={() => {}}
      target={target}
    />
  ));
  return { onChange, setRules };
}

describe("MobileNotifyPicker", () => {
  it("offers a channel's levels with Default naming the network's", () => {
    const { onChange } = setup({ kind: "buffer", bufferId: 7 });

    expect(
      screen.getByRole("heading", { name: "Notifications" }),
    ).toBeVisible();
    expect(screen.getByText("#ops", { selector: "p" })).toBeVisible();
    const levels = screen.getByRole("radiogroup", {
      name: "#ops notifies you about",
    });
    expect(
      [...levels.querySelectorAll("label")].map((label) => label.textContent),
    ).toEqual([
      "DefaultEvery message, from Settings",
      "Every message",
      "Mentions onlyWhen someone says your nick",
      "NothingUnread counts still show",
    ]);
    const byDefault = screen.getByRole("radio", { name: "Default" });
    expect(byDefault).toBeChecked();
    expect(byDefault).toHaveAccessibleDescription(
      "Every message, from Settings",
    );

    fireEvent.click(screen.getByRole("radio", { name: "Mentions only" }));
    expect(onChange).toHaveBeenCalledWith(1, {
      kind: "conversation_level",
      conversation: ops.notify?.conversation,
      level: "mentions",
    });
  });

  it("mutes a channel from its switch and says where the rules apply", () => {
    const { onChange } = setup({ kind: "buffer", bufferId: 7 });

    const mute = screen.getByRole("switch", { name: "Mute #ops" });
    expect(mute).toHaveAccessibleDescription(
      "Dims it and stops notifications except mentions",
    );
    fireEvent.click(mute);
    expect(onChange).toHaveBeenCalledWith(1, {
      kind: "mute",
      conversation: ops.notify?.conversation,
      muted: true,
    });
    expect(screen.getByText("Applies on all your devices.")).toBeVisible();
  });

  it("shows a direct message only its Mute switch", () => {
    setup(
      { kind: "buffer", bufferId: 8 },
      { rules: notifyRules({ source: "device" }) },
    );

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Mute bender" })).toBeChecked();
    expect(screen.getByText("On this device.")).toBeVisible();
  });

  it("shows a refused change on the page", () => {
    setup(
      { kind: "buffer", bufferId: 7 },
      {
        refusal: {
          control: "exceptions",
          messageKey: "engine.notify_rules_full",
        },
      },
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Too many exceptions on this network. Reset one first.",
    );
  });

  it("mutes and unmutes a closed DM's exception by its name", () => {
    const { onChange, setRules } = setup(
      {
        kind: "exception",
        networkId: 1,
        conversation: mutedBender.conversation,
      },
      { buffers: [ops], rules: notifyRules({ exceptions: [mutedBender] }) },
    );

    const mute = screen.getByRole("switch", { name: "Mute bender" });
    expect(mute).toBeChecked();
    fireEvent.click(mute);
    expect(onChange).toHaveBeenLastCalledWith(1, {
      kind: "mute",
      conversation: mutedBender.conversation,
      muted: false,
    });

    setRules(notifyRules());
    expect(mute).not.toBeChecked();
    fireEvent.click(mute);
    expect(onChange).toHaveBeenLastCalledWith(1, {
      kind: "mute",
      conversation: mutedBender.conversation,
      muted: true,
    });
  });
});

import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";
import type { BufferProjection } from "../../engine/protocol";
import { MobileChatActionSheet } from "./MobileChatActionSheet";

const channel: BufferProjection = {
  id: 3,
  network_id: 1,
  sync_state: "synced",
  kind: "channel",
  title: "#feedback",
  draft_key: "feedback",
  topic: null,
  unread: 0,
  mentions: 0,
  notify: {
    conversation: { kind: "channel", name: "#test" },
    effective: "every",
    set: null,
    network: "every",
    muted: false,
  },
};

function setup(buffer: BufferProjection) {
  const handlers = {
    onDismiss: vi.fn(),
    onMarkRead: vi.fn(),
    onOpenNotifications: vi.fn(),
    onRequestClose: vi.fn(),
    onToggleMute: vi.fn(),
  };
  render(() => (
    <MobileChatActionSheet
      buffer={buffer}
      rowRect={new DOMRect()}
      {...handlers}
    />
  ));
  const items = () =>
    screen
      .getByRole("dialog", { name: `Actions for ${buffer.title}` })
      .querySelectorAll("[data-chat-action]");
  return { handlers, items };
}

describe("MobileChatActionSheet", () => {
  it("lists Mute and the channel's Notifications page with its value", () => {
    const { handlers, items } = setup(channel);

    expect([...items()].map((item) => item.textContent)).toEqual([
      "Mark as read",
      "Mute",
      "Notifications Default ›",
      "Leave #feedback",
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Notifications Default" }),
    );
    expect(handlers.onOpenNotifications).toHaveBeenCalledWith(channel);
    expect(handlers.onDismiss).toHaveBeenCalledOnce();
  });

  it("offers Unmute on a muted channel and toggles it", () => {
    const muted: BufferProjection = {
      ...channel,
      notify: {
        conversation: { kind: "channel", name: "#test" },
        effective: "mentions",
        set: "mentions",
        network: "every",
        muted: true,
      },
    };
    const { handlers } = setup(muted);

    expect(
      screen.getByRole("button", { name: "Notifications Muted" }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Unmute" }));
    expect(handlers.onToggleMute).toHaveBeenCalledWith(muted);
    expect(handlers.onDismiss).toHaveBeenCalledOnce();
  });

  it("gives a direct message only Mute", () => {
    const { items } = setup({ ...channel, kind: "direct", title: "bender" });

    expect([...items()].map((item) => item.textContent)).toEqual([
      "Mark as read",
      "Mute",
      "Close bender",
    ]);
  });
});

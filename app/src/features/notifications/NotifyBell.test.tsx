import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";
import { NotifyBell } from "./NotifyBell";

function renderBell(mute = vi.fn()) {
  render(() => (
    <NotifyBell
      menuLabel="Notifications for #ops"
      sections={() => [
        {
          id: "level",
          label: "Notify me about",
          items: [
            {
              id: "mentions",
              label: "Mentions only",
              checked: true,
              onSelect: vi.fn(),
            },
          ],
        },
        { id: "mute", items: [{ id: "mute", label: "Mute", onSelect: mute }] },
      ]}
      state="mentions"
    />
  ));
  return screen.getByRole("button", { name: "Notifications: Mentions only" });
}

describe("NotifyBell", () => {
  it("shows the state as its icon, tooltip and name", () => {
    const bell = renderBell();

    expect(bell).toHaveAttribute("title", "Notifications: Mentions only");
    expect(bell.querySelector("[data-icon='at']")).not.toBeNull();
    expect(bell).toHaveAttribute("aria-haspopup", "menu");
    expect(bell).toHaveAttribute("aria-expanded", "false");
  });

  it("opens its choices, runs one and returns focus to the bell", async () => {
    const mute = vi.fn();
    const bell = renderBell(mute);

    fireEvent.click(bell);
    const menu = await screen.findByRole("menu", {
      name: "Notifications for #ops",
    });
    expect(bell).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("group", { name: "Notify me about" }),
    ).toBeVisible();
    const first = screen.getByRole("menuitemradio", { name: "Mentions only" });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menuitem", { name: "Mute" }), {
      key: "Enter",
    });

    expect(mute).toHaveBeenCalledOnce();
    expect(menu).not.toBeInTheDocument();
    expect(bell).toHaveFocus();
    expect(bell).toHaveAttribute("aria-expanded", "false");
  });

  it("closes, rather than reopens, when pressed while open", async () => {
    const bell = renderBell();
    fireEvent.click(bell);
    await screen.findByRole("menu");

    fireEvent.pointerDown(bell);
    fireEvent.click(bell);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.pointerDown(bell);
    fireEvent.click(bell);
    expect(await screen.findByRole("menu")).toBeVisible();
  });
});

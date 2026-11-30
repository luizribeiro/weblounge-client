import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { ContextMenu, contextMenuPosition } from "./ContextMenu";
import type { ContextMenuRequest } from "./context-menu";

describe("ContextMenu", () => {
  it("moves through items, activates one, and restores the invoker", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { invoker, open } = setup(first, second);

    open();
    const items = await screen.findAllByRole("menuitem");
    await waitFor(() => expect(items[0]).toHaveFocus());
    fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1] as HTMLElement, { key: "Enter" });

    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(invoker).toHaveFocus();
  });

  it("wraps arrow focus and restores focus on Escape", async () => {
    const { invoker, open } = setup(vi.fn(), vi.fn());

    open();
    const items = await screen.findAllByRole("menuitem");
    await waitFor(() => expect(items[0]).toHaveFocus());
    fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowUp" });
    expect(items[1]).toHaveFocus();
    invoker.focus();
    fireEvent.keyDown(invoker, { key: "Escape" });

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(invoker).toHaveFocus();
  });

  it("reserves a separated destructive group", async () => {
    const invoker = document.createElement("button");
    document.body.append(invoker);
    render(() => (
      <ContextMenu
        label="Conversation actions"
        onDismiss={() => {}}
        request={{ invoker, x: 0, y: 0 }}
        sections={[
          {
            id: "read",
            items: [{ id: "read", label: "Mark as read", onSelect: vi.fn() }],
          },
          {
            id: "close",
            items: [{ id: "close", label: "Close", onSelect: vi.fn() }],
            tone: "danger",
          },
        ]}
      />
    ));

    expect(await screen.findByRole("separator")).toBeInTheDocument();
  });

  it("separates nothing when the destructive group is the whole menu", async () => {
    const invoker = document.createElement("button");
    document.body.append(invoker);
    render(() => (
      <ContextMenu
        label="Message actions"
        onDismiss={() => {}}
        request={{ invoker, x: 0, y: 0 }}
        sections={[
          { id: "actions", items: [] },
          {
            id: "delete",
            items: [{ id: "delete", label: "Delete", onSelect: vi.fn() }],
            tone: "danger",
          },
        ]}
      />
    ));

    expect(
      await screen.findByRole("menuitem", { name: "Delete" }),
    ).toBeVisible();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("names a group of choices and marks the current one checked", async () => {
    const invoker = document.createElement("button");
    document.body.append(invoker);
    const choose = vi.fn();
    render(() => (
      <ContextMenu
        label="Actions for #ops"
        onDismiss={() => {}}
        request={{ invoker, x: 0, y: 0 }}
        sections={[
          {
            id: "actions",
            items: [{ id: "mute", label: "Mute #ops", onSelect: vi.fn() }],
          },
          {
            id: "level",
            label: "Notify me about",
            items: [
              {
                id: "default",
                label: "Default",
                detail: "Every message",
                checked: false,
                onSelect: vi.fn(),
              },
              {
                id: "mentions",
                label: "Mentions only",
                checked: true,
                onSelect: choose,
              },
            ],
          },
        ]}
      />
    ));

    const group = await screen.findByRole("group", { name: "Notify me about" });
    const choices = within(group).getAllByRole("menuitemradio");
    expect(choices.map((choice) => choice.textContent)).toEqual([
      "DefaultEvery message",
      "Mentions only",
    ]);
    expect(choices[0]).toHaveAttribute("aria-checked", "false");
    expect(choices[1]).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitem", { name: "Mute #ops" })).toBeVisible();
    expect(screen.getAllByRole("separator")).toHaveLength(1);

    const mute = screen.getByRole("menuitem", { name: "Mute #ops" });
    await waitFor(() => expect(mute).toHaveFocus());
    fireEvent.keyDown(mute, { key: "ArrowDown" });
    fireEvent.keyDown(choices[0] as HTMLElement, { key: "ArrowDown" });
    expect(choices[1]).toHaveFocus();
    fireEvent.keyDown(choices[1] as HTMLElement, { key: "Enter" });
    expect(choose).toHaveBeenCalledOnce();
  });

  it("keeps focus on an item while its menu's items are rebuilt", async () => {
    const invoker = document.createElement("button");
    document.body.append(invoker);
    const [muted, setMuted] = createSignal(false);
    render(() => (
      <ContextMenu
        label="Actions for #ops"
        onDismiss={() => {}}
        request={{ invoker, x: 0, y: 0 }}
        sections={[
          {
            id: "actions",
            items: [
              {
                id: "mute",
                label: muted() ? "Unmute #ops" : "Mute #ops",
                onSelect: vi.fn(),
              },
            ],
          },
        ]}
      />
    ));
    const item = await screen.findByRole("menuitem", { name: "Mute #ops" });
    await waitFor(() => expect(item).toHaveFocus());

    setMuted(true);

    expect(item).toHaveFocus();
    expect(item).toHaveAccessibleName("Unmute #ops");
  });

  it("keeps a menu opened near the right edge inside the viewport", async () => {
    const invoker = document.createElement("button");
    document.body.append(invoker);
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const sized = this.isConnected && this.childElementCount > 0;
        return new DOMRect(0, 0, sized ? 210 : 0, sized ? 40 : 0);
      });
    try {
      render(() => (
        <ContextMenu
          label="Actions"
          onDismiss={() => {}}
          request={{ invoker, x: window.innerWidth - 10, y: 10 }}
          sections={[
            {
              id: "read",
              items: [{ id: "read", label: "Mark as read", onSelect: vi.fn() }],
            },
          ]}
        />
      ));

      const menu = await screen.findByRole("menu");
      await waitFor(() =>
        expect(menu.style.getPropertyValue("--wl-context-menu-left")).toBe(
          `${window.innerWidth - 214}px`,
        ),
      );
    } finally {
      rect.mockRestore();
    }
  });
});

it("ends the menu at the point when asked to, still inside the viewport", () => {
  const menu = { width: 100, height: 50 };
  const viewport = { innerWidth: 400, innerHeight: 300 };

  expect(
    contextMenuPosition({ align: "end", x: 300, y: 40 }, menu, viewport),
  ).toEqual({ left: 200, top: 40 });
  expect(
    contextMenuPosition({ align: "end", x: 60, y: 40 }, menu, viewport),
  ).toEqual({ left: 4, top: 40 });
});

it("keeps the menu inside the viewport", () => {
  expect(
    contextMenuPosition(
      { x: 190, y: 90 },
      { width: 100, height: 50 },
      { innerWidth: 200, innerHeight: 100 },
    ),
  ).toEqual({ left: 96, top: 46 });
});

function setup(first: () => void, second: () => void) {
  const invoker = document.createElement("button");
  document.body.append(invoker);
  const [request, setRequest] = createSignal<ContextMenuRequest>();
  render(() => (
    <ContextMenu
      label="Conversation actions"
      onDismiss={() => setRequest(undefined)}
      request={request()}
      sections={[
        {
          id: "actions",
          items: [
            { id: "first", label: "First", onSelect: first },
            { id: "second", label: "Second", onSelect: second },
          ],
        },
      ]}
    />
  ));
  return {
    invoker,
    open: () => setRequest({ invoker, x: 10, y: 10 }),
  };
}

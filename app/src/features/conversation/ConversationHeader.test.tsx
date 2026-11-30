import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createMemo, createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { ConversationHeader } from "./ConversationHeader";

it("renders one-line identity and routes both header controls", () => {
  const toggleSidebar = vi.fn();
  const toggleMembers = vi.fn();
  render(() => (
    <ConversationHeader
      membersTooltip="Toggle member list (Ctrl+.)"
      memberCount={1284}
      membersPressed={true}
      onToggleMembers={toggleMembers}
      onToggleSidebar={toggleSidebar}
      sidebarTooltip="Toggle channel list (Ctrl+Alt+S)"
      sync={() => ({ interrupted: false, progressing: false })}
      title="#lounge"
      topic="A very long channel topic"
    />
  ));

  expect(screen.getByRole("heading", { name: "#lounge" })).toBeInTheDocument();
  expect(
    screen.getByText("A very long channel topic").closest("[data-selectable]"),
  ).toBeNull();
  expect(screen.getByText("1,284")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Toggle member list" }),
  ).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Toggle channel list" }));
  fireEvent.click(screen.getByRole("button", { name: "Toggle member list" }));
  expect(toggleSidebar).toHaveBeenCalledOnce();
  expect(toggleMembers).toHaveBeenCalledOnce();
});

it("switches from a channel with a cleared topic to a DM", () => {
  const [buffer, setBuffer] = createSignal<{
    readonly title: string;
    readonly memberCount?: number;
  }>({ title: "#another", memberCount: 1 });
  const [topicShown, setTopicShown] = createSignal(true);
  const active = createMemo(buffer);
  render(() => (
    <ConversationHeader
      membersTooltip="Toggle member list"
      memberCount={
        active().memberCount !== undefined ? active().memberCount : undefined
      }
      onToggleMembers={() => {}}
      onToggleSidebar={() => {}}
      sidebarTooltip="Toggle channel list"
      sync={() => ({ interrupted: false, progressing: false })}
      title={active().title}
      topic={topicShown() ? active().title : undefined}
    />
  ));

  setTopicShown(false);
  setBuffer({ title: "composer" });

  expect(screen.getByRole("heading", { name: "composer" })).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Toggle member list" }),
  ).toBeNull();
});

it("names a DM peer's presence and drops it when the pane leaves the DM", () => {
  const [buffer, setBuffer] = createSignal<{
    readonly title: string;
    readonly presence?: "online" | "away" | "offline";
  }>({ title: "ana", presence: "away" });
  const active = createMemo(buffer);
  const { container } = render(() => (
    <ConversationHeader
      membersTooltip="Toggle member list"
      onToggleMembers={() => {}}
      onToggleSidebar={() => {}}
      peer={
        active().presence !== undefined
          ? { presence: active().presence, bot: false }
          : undefined
      }
      sidebarTooltip="Toggle channel list"
      sync={() => ({ interrupted: false, progressing: false })}
      title={active().title}
    />
  ));

  expect(container.querySelector("[data-direct-presence]")).toHaveTextContent(
    "Away",
  );

  setBuffer({ title: "#lounge" });

  expect(screen.getByRole("heading", { name: "#lounge" })).toBeVisible();
  expect(container.querySelector("[data-direct-presence]")).toBeNull();
});

it("keeps the bell, and its focus, when the conversation's rule changes", () => {
  const [state, setState] = createSignal<"every" | "mentions">("every");
  render(() => (
    <ConversationHeader
      bell={{ state: state(), menuLabel: "Notifications", sections: () => [] }}
      membersTooltip="Toggle member list"
      onToggleMembers={() => {}}
      onToggleSidebar={() => {}}
      sidebarTooltip="Toggle channel list"
      sync={() => ({ interrupted: false, progressing: false })}
      title="#ops"
    />
  ));
  const bell = screen.getByRole("button", {
    name: "Notifications: Every message",
  });
  bell.focus();

  setState("mentions");

  expect(bell).toHaveAccessibleName("Notifications: Mentions only");
  expect(bell).toHaveFocus();
});

it("puts the notification bell before the member list toggle", () => {
  render(() => (
    <ConversationHeader
      bell={{
        state: "mentions",
        menuLabel: "Notifications for #ops",
        sections: () => [],
      }}
      membersTooltip="Toggle member list"
      memberCount={3}
      onToggleMembers={() => {}}
      onToggleSidebar={() => {}}
      sidebarTooltip="Toggle channel list"
      sync={() => ({ interrupted: false, progressing: false })}
      title="#ops"
    />
  ));

  expect(
    screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label")),
  ).toEqual([
    "Toggle channel list",
    "Notifications: Mentions only",
    "Toggle member list",
  ]);
});

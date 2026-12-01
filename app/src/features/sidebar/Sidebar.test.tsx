import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { ActionRegistry } from "../../actions/action-registry";
import type { CommandSpec } from "../../engine/protocol";
import { installContextMenuHandler } from "../../ui/context-menu";
import type { SidebarBuffer } from "./NetworkSection";
import type { SidebarListController } from "./Sidebar";
import { Sidebar } from "./Sidebar";

it("groups projected buffers and routes sidebar actions through commands", () => {
  const show = vi.fn();
  const server = vi.fn();
  const switcher = vi.fn();
  const registry = new ActionRegistry(
    {
      "network.open-server": server,
      "pane.show-buffer": show,
      "switcher.open": switcher,
    },
    "other",
  );
  render(() => (
    <Sidebar
      activeBufferId={2}
      buffers={[
        {
          id: 1,
          network_id: 7,
          sync_state: "synced" as const,
          kind: "server",
          title: "Local Ergo",
          ...{ draft_key: "test:server" },
          topic: null,
          unread: 0,
          mentions: 0,
        },
        {
          id: 2,
          network_id: 7,
          sync_state: "synced" as const,
          kind: "channel",
          title: "#lounge",
          ...{ draft_key: "test:#lounge" },
          topic: null,
          unread: 3,
          mentions: 1,
        },
      ]}
      commandContext={{ bufferCount: 2, listActive: true }}
      networks={[
        {
          id: 7,
          label: "Local Ergo",
          nickname: "weblounge",
          state: "online",
        },
      ]}
      registerListController={() => {}}
      registry={registry}
      visibleBufferIds={new Set([2])}
    />
  ));

  expect(screen.getByText("1 network")).toBeInTheDocument();
  expect(
    screen
      .getByRole("complementary", { name: "Channel list" })
      .querySelector("footer"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Jump to" }));
  expect(switcher).toHaveBeenCalledOnce();
  expect(
    screen.queryByRole("button", { name: "Add network" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Settings" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "#lounge" }));
  fireEvent.click(screen.getByRole("button", { name: "Local Ergo, online" }));
  expect(show).toHaveBeenCalledWith(
    expect.objectContaining({ targetBufferId: 2 }),
  );
  expect(server).toHaveBeenCalledWith(
    expect.objectContaining({ targetBufferId: 1, targetNetworkId: 7 }),
  );
});

it("opens Settings from the header beside the switcher", () => {
  const settings = vi.fn();
  const registry = new ActionRegistry(
    { "settings.open": settings, "switcher.open": vi.fn() },
    "macos",
  );
  render(() => (
    <Sidebar
      buffers={[]}
      commandContext={{ bufferCount: 0, listActive: false }}
      networks={[]}
      registerListController={() => {}}
      registry={registry}
      visibleBufferIds={new Set()}
    />
  ));
  const button = screen.getByRole("button", { name: "Settings" });

  expect(button).toHaveAttribute("aria-haspopup", "dialog");
  expect(button).toHaveAttribute("aria-keyshortcuts", "Meta+Shift+Comma");
  expect(button).toHaveAttribute("title", "Settings (⇧⌘,)");
  expect(button.querySelector('[data-icon="gear"]')).not.toBeNull();
  expect(button.previousElementSibling).toBe(
    screen.getByRole("button", { name: "Jump to" }),
  );
  fireEvent.click(button);
  expect(settings).toHaveBeenCalledOnce();
});

it("moves roving focus through real list commands", () => {
  let controller: SidebarListController | undefined;
  const registry = new ActionRegistry(
    {
      "list.next": () => controller?.next(),
      "list.previous": () => controller?.previous(),
    },
    "other",
  );
  const context = { bufferCount: 2, listActive: true };
  render(() => (
    <fieldset onKeyDown={(event) => registry.handleKeydown(event, context)}>
      <Sidebar
        activeBufferId={1}
        buffers={[
          {
            id: 1,
            network_id: 7,
            sync_state: "synced" as const,
            kind: "server",
            title: "Local Ergo",
            ...{ draft_key: "test:server" },
            topic: null,
            unread: 0,
            mentions: 0,
          },
          {
            id: 2,
            network_id: 7,
            sync_state: "synced" as const,
            kind: "channel",
            title: "#lounge",
            ...{ draft_key: "test:#lounge" },
            topic: null,
            unread: 0,
            mentions: 0,
          },
        ]}
        commandContext={context}
        networks={[
          {
            id: 7,
            label: "Local Ergo",
            nickname: "weblounge",
            state: "online",
          },
        ]}
        registerListController={(value) => {
          controller = value;
        }}
        registry={registry}
        visibleBufferIds={new Set()}
      />
    </fieldset>
  ));
  const server = screen.getByRole("button", { name: "Local Ergo, online" });
  const channel = screen.getByRole("button", { name: "#lounge" });

  server.focus();
  fireEvent.keyDown(server, { key: "ArrowDown" });
  expect(channel).toHaveFocus();
  expect(channel).toHaveAttribute("tabindex", "0");

  fireEvent.keyDown(channel, { key: "ArrowUp" });
  expect(server).toHaveFocus();
});

it("shows only runnable row-menu items and dispatches against its target", async () => {
  const markRead = vi.fn();
  const runCommand = vi.fn();
  const closeDirect = vi.fn(async () => true);
  const registry = new ActionRegistry(
    { "buffer.mark-read": markRead },
    "other",
    [
      channelCommand("cycle"),
      channelCommand("topic"),
      destructiveCommand("part"),
      destructiveCommand("close"),
    ],
    runCommand,
  );
  const removeContextMenuHandler = installContextMenuHandler(document);
  renderTargetSidebar(registry, closeDirect);
  const channel = screen.getByRole("button", {
    name: "#lounge, 3 unread",
  });

  fireEvent.contextMenu(channel);
  expect(await screen.findByRole("menu")).toHaveAccessibleName(
    "Actions for #lounge",
  );
  expect(
    screen.getAllByRole("menuitem").map((item) => item.textContent),
  ).toEqual(["Mark as read", "Leave channel"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Mark as read" }));
  expect(markRead).toHaveBeenCalledWith(
    expect.objectContaining({ targetBufferId: 2, targetUnread: true }),
  );

  fireEvent.contextMenu(channel);
  fireEvent.click(screen.getByRole("menuitem", { name: "Leave channel" }));
  expect(
    screen.getByRole("alertdialog", { name: "Leave #lounge?" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  expect(runCommand).toHaveBeenCalledWith(
    expect.objectContaining({ name: "part" }),
    expect.objectContaining({ targetBufferId: 2 }),
  );

  fireEvent.contextMenu(screen.getByRole("button", { name: "alice" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Close conversation" }));
  expect(closeDirect).toHaveBeenCalledWith(
    expect.objectContaining({ id: 3, title: "alice" }),
    2,
  );
  removeContextMenuHandler();
});

it("offers a channel Mute and its level choices before Leave, and a DM only Mute", async () => {
  const handlers = {
    "buffer.mark-read": vi.fn(),
    "notify.mute": vi.fn(),
    "notify.set-level": vi.fn(),
    "notify.unmute": vi.fn(),
  };
  const registry = new ActionRegistry(
    handlers,
    "other",
    [destructiveCommand("part"), destructiveCommand("close")],
    vi.fn(),
  );
  const following = {
    conversation: { kind: "channel", name: "#test" },
    effective: "mentions",
    set: null,
    network: "mentions",
    muted: false,
  } as const;
  const removeContextMenuHandler = installContextMenuHandler(document);
  renderTargetSidebar(
    registry,
    vi.fn(async () => true),
    "online",
    [
      { ...buffer(2, "channel", "#lounge", 0), notify: following },
      {
        ...buffer(3, "direct", "alice", 0),
        notify: { ...following, muted: true },
      },
    ],
  );

  fireEvent.contextMenu(screen.getByRole("button", { name: "#lounge" }));
  const menu = await screen.findByRole("menu", { name: "Actions for #lounge" });
  expect(
    menuEntries(menu).map((item) => [
      item.getAttribute("role"),
      item.textContent,
    ]),
  ).toEqual([
    ["menuitem", "Mute #lounge"],
    ["menuitemradio", "DefaultMentions & DMs"],
    ["menuitemradio", "Every message"],
    ["menuitemradio", "Mentions only"],
    ["menuitemradio", "Nothing"],
    ["menuitem", "Leave channel"],
  ]);
  const group = within(menu).getByRole("group", { name: "Notify me about" });
  expect(
    within(group).getByRole("menuitemradio", { name: /^Default/u }),
  ).toHaveAttribute("aria-checked", "true");
  expect(
    within(menu)
      .getByRole("menuitem", { name: "Mute #lounge" })
      .querySelector("[data-icon='bell-off']"),
  ).not.toBeNull();

  fireEvent.click(
    within(group).getByRole("menuitemradio", { name: "Nothing" }),
  );
  expect(handlers["notify.set-level"]).toHaveBeenCalledWith(
    expect.objectContaining({ notifyLevel: "nothing", targetBufferId: 2 }),
  );

  fireEvent.contextMenu(screen.getByRole("button", { name: "alice, muted" }));
  const direct = await screen.findByRole("menu", { name: "Actions for alice" });
  expect(menuEntries(direct).map((item) => item.textContent)).toEqual([
    "Unmute alice",
    "Close conversation",
  ]);
  fireEvent.click(
    within(direct).getByRole("menuitem", { name: "Unmute alice" }),
  );
  expect(handlers["notify.unmute"]).toHaveBeenCalledWith(
    expect.objectContaining({ targetBufferId: 3 }),
  );
  removeContextMenuHandler();
});

it("keeps an open row menu in step with its conversation", async () => {
  const registry = new ActionRegistry(
    { "notify.mute": vi.fn(), "notify.unmute": vi.fn() },
    "other",
  );
  const notify = {
    conversation: { kind: "channel", name: "#test" },
    effective: "every",
    set: null,
    network: "every",
    muted: false,
  } as const;
  const [buffers, setBuffers] = createSignal<readonly SidebarBuffer[]>([
    { ...buffer(2, "channel", "#lounge", 0), notify },
  ]);
  const removeContextMenuHandler = installContextMenuHandler(document);
  render(() => (
    <Sidebar
      buffers={buffers()}
      commandContext={{ bufferCount: 1, connected: true, listActive: true }}
      networks={[
        { id: 7, label: "Local Ergo", nickname: "weblounge", state: "online" },
      ]}
      registerListController={() => {}}
      registry={registry}
      visibleBufferIds={new Set()}
    />
  ));

  fireEvent.contextMenu(screen.getByRole("button", { name: "#lounge" }));
  const menu = await screen.findByRole("menu", { name: "Actions for #lounge" });
  setBuffers([
    {
      ...buffer(2, "channel", "#lounge", 0),
      notify: { ...notify, muted: true },
    },
  ]);

  expect(within(menu).getByRole("menuitem")).toHaveTextContent(
    "Unmute #lounge",
  );
  removeContextMenuHandler();
});

it("leaves a channel from its close button only after confirming, and closes a DM at once", () => {
  const runCommand = vi.fn();
  const closeDirect = vi.fn(async () => true);
  const registry = new ActionRegistry(
    {},
    "other",
    [destructiveCommand("part"), destructiveCommand("close")],
    runCommand,
  );
  renderTargetSidebar(registry, closeDirect);

  fireEvent.click(screen.getByRole("button", { name: "Leave channel" }));
  expect(runCommand).not.toHaveBeenCalled();
  fireEvent.click(
    within(
      screen.getByRole("alertdialog", { name: "Leave #lounge?" }),
    ).getByRole("button", { name: "Cancel" }),
  );
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Leave channel" }));
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  expect(runCommand).toHaveBeenCalledWith(
    expect.objectContaining({ name: "part" }),
    expect.objectContaining({ targetBufferId: 2 }),
  );

  fireEvent.click(
    screen.getByRole("button", { name: "Close conversation with alice" }),
  );
  expect(closeDirect).toHaveBeenCalledWith(
    expect.objectContaining({ id: 3, title: "alice" }),
    2,
  );
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("offers no leave button while the channel's network is not connected", () => {
  const registry = new ActionRegistry(
    {},
    "other",
    [destructiveCommand("part"), destructiveCommand("close")],
    vi.fn(),
  );
  renderTargetSidebar(
    registry,
    vi.fn(async () => true),
    "connecting",
  );

  expect(
    screen.queryByRole("button", { name: "Leave channel" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Close conversation with alice" }),
  ).toBeInTheDocument();
});

it("middle-click closes any conversation row, past the ninth too, but never the network row", () => {
  const closeDirect = vi.fn(async () => true);
  const registry = new ActionRegistry(
    {},
    "other",
    [destructiveCommand("part"), destructiveCommand("close")],
    vi.fn(),
  );
  const channels = Array.from({ length: 10 }, (_, index) =>
    buffer(10 + index, "channel", `#room${index}`, 0),
  );
  renderTargetSidebar(registry, closeDirect, "online", [
    { ...buffer(1, "channel", "Local Ergo", 0), kind: "server" },
    ...channels,
    buffer(3, "direct", "alice", 0),
  ]);
  const middleClick = (name: string) =>
    fireEvent(
      screen.getByRole("button", { name }),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );

  middleClick("Local Ergo, online");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  middleClick("#room9");
  expect(
    screen.getByRole("alertdialog", { name: "Leave #room9?" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  middleClick("alice");
  const rowAboveAlice = channels.at(-1)?.id;
  expect(closeDirect).toHaveBeenCalledWith(
    expect.objectContaining({ id: 3 }),
    rowAboveAlice,
  );
});

/** Every item in DOM order, plain and checkable alike. */
function menuEntries(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>("[role^='menuitem']")];
}

function renderTargetSidebar(
  registry: ActionRegistry,
  closeDirect: () => Promise<boolean>,
  state: "connecting" | "online" = "online",
  buffers: readonly SidebarBuffer[] = [
    buffer(2, "channel", "#lounge", 3),
    buffer(3, "direct", "alice", 0),
  ],
) {
  return render(() => (
    <Sidebar
      buffers={buffers}
      commandContext={{ bufferCount: 2, connected: true, listActive: true }}
      networks={[
        {
          id: 7,
          label: "Local Ergo",
          nickname: "weblounge",
          state,
        },
      ]}
      onCloseDirect={closeDirect}
      registerListController={() => {}}
      registry={registry}
      visibleBufferIds={new Set()}
    />
  ));
}

function buffer(
  id: number,
  kind: "channel" | "direct",
  title: string,
  unread: number,
) {
  return {
    id,
    network_id: 7,
    sync_state: "synced" as const,
    kind,
    title,
    draft_key: `test:${title}`,
    topic: null,
    unread,
    mentions: 0,
  };
}

function channelCommand(name: "cycle" | "topic"): CommandSpec {
  return {
    name,
    aliases: [],
    arguments: [
      { name: "channel", kind: "channel", required: false, rest: false },
    ],
    usage: `cmd.${name}.usage`,
    description: `cmd.${name}.description`,
    requirements: [{ type: "connected" }],
    permission: "anyone",
    surfaces: ["channel_menu"],
    confirm: "none",
    secret_arguments: false,
  };
}

function destructiveCommand(name: "close" | "part"): CommandSpec {
  return {
    name,
    aliases: [],
    arguments:
      name === "part"
        ? [{ name: "channel", kind: "channel", required: false, rest: false }]
        : [],
    usage: `cmd.${name}.usage`,
    description: `cmd.${name}.description`,
    menu_label: `cmd.${name}.menu`,
    requirements: [{ type: "connected" }],
    permission: "anyone",
    surfaces: ["channel_menu"],
    confirm: "menu",
    confirmation_prompt: `cmd.${name}.confirmation_prompt`,
    confirmation_action: `cmd.${name}.confirmation_action`,
    secret_arguments: false,
  };
}

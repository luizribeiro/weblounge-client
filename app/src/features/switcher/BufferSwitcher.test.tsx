import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, Show } from "solid-js";
import { expect, it, vi } from "vitest";
import type { OpenRow } from "../../engine/generated/OpenRow";
import type {
  BufferProjection,
  EngineRequestEnvelope,
  NetworkProjection,
} from "../../engine/protocol";
import { BufferSwitcher } from "./BufferSwitcher";
import { createOpenSearch } from "./open-search";

const networks: readonly NetworkProjection[] = [
  { id: 1, label: "Libera", nickname: "me", state: "online" },
  { id: 2, label: "OFTC", nickname: "me", state: "online" },
];
const buffers = [
  buffer(1, "#general", 1),
  { ...buffer(2, "Alice", 2, "direct"), unread: 3, mentions: 1 },
  buffer(3, "#solid-dev", 1),
];

it("filters, moves the active option, and opens the selected buffer", async () => {
  const [open, setOpen] = createSignal(true);
  const opened = vi.fn((_: number) => setOpen(false));
  render(() => (
    <Show when={open()}>
      <BufferSwitcher
        actions={[]}
        buffers={buffers}
        networks={networks}
        onDismiss={() => setOpen(false)}
        onOpen={opened}
        onRunAction={() => false}
        recentActionIds={[]}
        recentBufferIds={[1]}
      />
    </Show>
  ));
  await Promise.resolve();
  const input = screen.getByRole("combobox", { name: "Jump to" });
  expect(input).toHaveAttribute(
    "aria-activedescendant",
    "buffer-switcher-option-1",
  );

  fireEvent.input(input, { target: { value: "sdev" } });
  expect(screen.getByRole("option", { name: /#solid-dev/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.queryByRole("option", { name: /#general/u })).toBeNull();

  fireEvent.input(input, { target: { value: "" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(screen.getByRole("option", { name: /Alice/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(input, { key: "Enter" });
  expect(opened).toHaveBeenCalledWith(2);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("switches to commands with a leading greater-than and back on deletion", () => {
  const run = vi.fn(() => true);
  render(() => (
    <BufferSwitcher
      actions={[
        {
          id: "members.toggle",
          title: "Toggle member list",
          group: "View",
          shortcut: { labels: ["Ctrl+."], ariaKeyShortcuts: "Control+." },
        },
      ]}
      buffers={buffers}
      networks={networks}
      onDismiss={() => {}}
      onOpen={() => {}}
      onRunAction={run}
      recentActionIds={[]}
      recentBufferIds={[]}
    />
  ));
  const input = screen.getByRole("combobox", { name: "Jump to" });

  fireEvent.input(input, { target: { value: ">member" } });
  expect(
    screen.getByRole("combobox", { name: "Run a command" }),
  ).toHaveAttribute("aria-controls", "omnibar-results");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(run).toHaveBeenCalledWith("members.toggle");

  fireEvent.input(input, { target: { value: "member" } });
  expect(screen.getByRole("combobox", { name: "Jump to" })).toBeInTheDocument();
});

it("leads with the sidebar's prefix and bolds unread names", () => {
  render(() => (
    <BufferSwitcher
      actions={[]}
      buffers={[
        ...buffers,
        { ...buffer(4, "Bea", 1, "direct"), peer_presence: "away" },
        { ...buffer(5, "deploybot", 2, "direct"), peer_bot: true },
      ]}
      networks={networks}
      onDismiss={() => {}}
      onOpen={() => {}}
      onRunAction={() => false}
      recentActionIds={[]}
      recentBufferIds={[]}
    />
  ));
  const row = (name: RegExp) => screen.getByRole("option", { name });

  expect(
    row(/^#general/u).querySelector("[data-channel-sign]"),
  ).toHaveTextContent("#");
  expect(row(/^Bea/u).querySelector("[data-presence-dot]")).toHaveAttribute(
    "data-presence",
    "away",
  );
  expect(row(/^deploybot/u).querySelector("[data-peer-bot]")).not.toBeNull();
  const emphasized = (name: RegExp) =>
    row(name).querySelector("[data-omnibar-name]")?.className ?? "";
  expect(emphasized(/^Alice/u)).not.toBe(emphasized(/^Bea/u));
  expect(emphasized(/^Bea/u)).toBe(emphasized(/^#general/u));
});

it.each([
  ["two networks", networks, "OFTC"],
  ["one network", networks.slice(1), undefined],
] as const)(
  "names the network after each row with %s",
  (_, connected, suffix) => {
    render(() => (
      <BufferSwitcher
        actions={[]}
        buffers={buffers}
        networks={connected}
        onDismiss={() => {}}
        onOpen={() => {}}
        onRunAction={() => false}
        recentActionIds={[]}
        recentBufferIds={[]}
      />
    ));
    const alice = screen.getByRole("option", { name: /^Alice/u });
    expect(alice).toHaveAccessibleName(
      ["Alice", suffix, "3 unread, including mentions"]
        .filter(Boolean)
        .join(", "),
    );

    if (suffix === undefined)
      expect(alice.querySelector("[data-omnibar-suffix]")).toBeNull();
    else
      expect(alice.querySelector("[data-omnibar-suffix]")).toHaveTextContent(
        suffix,
      );
  },
);

it("shows only an action's primary chord and keeps the rest in its tooltip", () => {
  render(() => (
    <BufferSwitcher
      actions={[
        {
          id: "buffer.previous",
          title: "Previous buffer",
          group: "Navigation",
          shortcut: {
            labels: ["⌥↑", "⌃⇧Tab", "⇧⌘["],
            ariaKeyShortcuts:
              "Alt+ArrowUp Control+Shift+Tab Meta+Shift+BracketLeft",
          },
        },
      ]}
      buffers={buffers}
      initialMode="commands"
      networks={networks}
      onDismiss={() => {}}
      onOpen={() => {}}
      onRunAction={() => true}
      recentActionIds={[]}
      recentBufferIds={[]}
    />
  ));
  const option = screen.getByRole("option", { name: /Previous buffer/u });

  const chords = option.querySelectorAll("[data-chord]");
  expect(chords).toHaveLength(1);
  expect(chords[0]?.querySelector(".visually-hidden")).toHaveTextContent(
    /^⌥↑$/u,
  );
  expect(option).toHaveAttribute("title", "⌥↑ / ⌃⇧Tab / ⇧⌘[");
  expect(option).toHaveAttribute(
    "aria-keyshortcuts",
    "Alt+ArrowUp Control+Shift+Tab Meta+Shift+BracketLeft",
  );
});

function buffer(
  id: number,
  title: string,
  networkId: number,
  kind: BufferProjection["kind"] = "channel",
): BufferProjection {
  return {
    id,
    network_id: networkId,
    kind,
    sync_state: "synced",
    title,
    draft_key: `${networkId}:${title}`,
    topic: null,
    unread: 0,
    mentions: 0,
  };
}

function openHarness() {
  const sent: EngineRequestEnvelope[] = [];
  const search = createOpenSearch((envelope) => sent.push(envelope));
  const answer = (rows: readonly OpenRow[], pending = false) => {
    const last = sent.at(-1);
    if (last?.request.type !== "search_open") throw new Error("no search");
    search.handle({
      type: "open_results",
      command_id: last.id,
      network_id: last.request.network_id,
      query: last.request.query,
      rows: [...rows],
      pending,
    });
  };
  const asked = () =>
    sent.flatMap(({ request }) =>
      request.type === "search_open" ? [[request.query, request.scope]] : [],
    );
  return { answer, asked, search };
}

const openRows: readonly OpenRow[] = [
  { type: "person", nick: "dana", presence: "away", bot: false },
  { type: "person", nick: "iris", presence: null, bot: true },
  { type: "channel", name: "#music", topic: "what's playing", users: 15 },
  { type: "joined", name: "#solid-dev", topic: "signals", buffer_id: 3 },
  { type: "new_channel", name: "#knitting" },
];

function renderOpen(
  harness: ReturnType<typeof openHarness>,
  initialMode: "buffers" | "open" = "open",
) {
  const openRow = vi.fn<(row: OpenRow) => void>();
  const opened = vi.fn<(bufferId: number) => void>();
  render(() => (
    <BufferSwitcher
      actions={[]}
      buffers={buffers}
      initialMode={initialMode}
      networks={networks}
      onDismiss={() => {}}
      onOpen={opened}
      onOpenRow={openRow}
      onRunAction={() => false}
      openNetworkId={1}
      openSearch={harness.search}
      recentActionIds={[]}
      recentBufferIds={[]}
    />
  ));
  return { input: () => screen.getByRole("combobox"), opened, openRow };
}

it("opens with a plus typed and asks the engine on every change", () => {
  const harness = openHarness();
  const { input } = renderOpen(harness);

  expect(
    screen.getByRole("combobox", { name: "Search channels and people" }),
  ).toHaveValue("+");
  expect(
    screen.getByRole("dialog", { name: "Open a conversation" }),
  ).toBeInTheDocument();
  fireEvent.input(input(), { target: { value: "+c" } });
  fireEvent.input(input(), { target: { value: "+ca" } });
  fireEvent.input(input(), { target: { value: "gen" } });

  expect(screen.getByRole("combobox", { name: "Jump to" })).toBeInTheDocument();
  expect(harness.asked()).toEqual([
    ["", "panel"],
    ["c", "panel"],
    ["ca", "panel"],
  ]);
});

it("renders each open row kind in the omnibar grid", () => {
  const harness = openHarness();
  renderOpen(harness);
  harness.answer(openRows);
  const row = (name: RegExp) => screen.getByRole("option", { name });
  const slot = (name: RegExp) =>
    row(name).querySelector("[data-omnibar-slot]")?.textContent;

  expect(row(/^dana/u).querySelector("[data-presence-dot]")).toHaveAttribute(
    "data-presence",
    "away",
  );
  expect(row(/^iris/u).querySelector("[data-peer-bot]")).not.toBeNull();
  expect(row(/^#music/u)).toHaveAccessibleName(
    "#music, what's playing, 15 users",
  );
  expect(
    row(/^#music/u).querySelector("[data-channel-sign]"),
  ).toHaveTextContent("#");
  expect(
    row(/^#music/u).querySelector("[data-omnibar-suffix]"),
  ).toHaveTextContent("what's playing");
  expect(slot(/^#music/u)).toBe("15");
  expect(slot(/^#solid-dev/u)).toBe("");
  expect(slot(/^dana/u)).toBe("");
  expect(row(/^#knitting/u).querySelector("[data-omnibar-suffix]")).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("5 results");
});

it.each(openRows.map((row) => [row.type, row] as const))(
  "hands the selected %s row to its opener on Enter",
  (_, chosen) => {
    const harness = openHarness();
    const { input, openRow } = renderOpen(harness);
    harness.answer(openRows);

    for (const row of openRows) {
      if (row === chosen) break;
      fireEvent.keyDown(input(), { key: "ArrowDown" });
    }
    fireEvent.keyDown(input(), { key: "Enter" });

    expect(openRow).toHaveBeenCalledWith(chosen);
  },
);

it("says nothing matches only once no lookup can add a row", () => {
  const harness = openHarness();
  const { input } = renderOpen(harness);
  harness.answer(openRows.slice(0, 1));
  fireEvent.input(input(), { target: { value: "+zed" } });

  harness.answer([], true);
  expect(screen.getByRole("option", { name: /^dana/u })).toBeInTheDocument();
  expect(screen.getByRole("listbox")).not.toHaveTextContent("Nothing");
  expect(screen.getByRole("listbox")).toHaveAttribute("aria-busy", "true");

  harness.answer([]);
  expect(screen.getByRole("listbox")).toHaveAttribute("aria-busy", "false");
  expect(screen.queryByRole("option")).toBeNull();
  expect(screen.getByRole("listbox")).toHaveTextContent("Nothing matches");
  expect(screen.getByRole("status")).toHaveTextContent("Nothing matches");
});

it("keeps Jump to's rows, inert, until a typed plus has open rows to show", () => {
  const harness = openHarness();
  const { input, opened, openRow } = renderOpen(harness, "buffers");
  const dialog = screen.getByRole("dialog");
  fireEvent.input(input(), { target: { value: "+" } });

  expect(screen.getByRole("dialog", { name: "Open a conversation" })).toBe(
    dialog,
  );
  expect(screen.getByRole("listbox")).toHaveAttribute("aria-busy", "true");
  harness.answer([], true);
  const general = screen.getByRole("option", { name: /^#general/u });
  expect(screen.getByRole("status").textContent).toBe("");
  fireEvent.keyDown(input(), { key: "Enter" });
  fireEvent.click(general);
  expect(opened).not.toHaveBeenCalled();

  harness.answer(openRows.slice(0, 1), true);
  expect(screen.queryByRole("option", { name: /^#general/u })).toBeNull();
  fireEvent.keyDown(input(), { key: "Enter" });
  expect(openRow).toHaveBeenCalledWith(openRows[0]);
});

it("keeps the last matches, inert, while Jump to falls through", () => {
  const harness = openHarness();
  const { input, opened } = renderOpen(harness, "buffers");
  fireEvent.input(input(), { target: { value: "gener" } });
  fireEvent.input(input(), { target: { value: "genex" } });

  expect(harness.asked()).toEqual([["genex", "switcher"]]);
  expect(
    screen.getByRole("option", { name: /^#general/u }),
  ).toBeInTheDocument();
  fireEvent.keyDown(input(), { key: "Enter" });
  expect(opened).not.toHaveBeenCalled();

  harness.answer([]);
  expect(screen.queryByRole("option")).toBeNull();
  expect(screen.getByRole("listbox")).toHaveTextContent(
    "No matching conversations.",
  );
});

it("falls through to people and channels when nothing open matches", () => {
  const harness = openHarness();
  const { input, openRow } = renderOpen(harness, "buffers");

  fireEvent.input(input(), { target: { value: "general" } });
  expect(harness.asked()).toEqual([]);
  fireEvent.input(input(), { target: { value: "carol" } });
  expect(harness.asked()).toEqual([["carol", "switcher"]]);
  expect(screen.queryByText("No matching conversations.")).toBeNull();

  const carol: OpenRow = {
    type: "person",
    nick: "carol",
    presence: "online",
    bot: false,
  };
  harness.answer([carol]);
  fireEvent.keyDown(input(), { key: "Enter" });
  expect(openRow).toHaveBeenCalledWith(carol);

  fireEvent.input(input(), { target: { value: "gen" } });
  expect(
    screen.getByRole("option", { name: /^#general/u }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /^carol/u })).toBeNull();
});

it("switches to open mode in place when the palette runs Open a conversation", () => {
  const harness = openHarness();
  const run = vi.fn(() => true);
  const dismiss = vi.fn();
  render(() => (
    <BufferSwitcher
      actions={[
        {
          id: "buffer.open",
          title: "Open a conversation",
          group: "Navigation",
          shortcut: {
            labels: ["Ctrl+Alt+K"],
            ariaKeyShortcuts: "Control+Alt+k",
          },
        },
      ]}
      buffers={buffers}
      initialMode="commands"
      networks={networks}
      onDismiss={dismiss}
      onOpen={() => {}}
      onRunAction={run}
      openNetworkId={1}
      openSearch={harness.search}
      recentActionIds={[]}
      recentBufferIds={[]}
    />
  ));
  const option = screen.getByRole("option", { name: /Open a conversation/u });
  expect(option.querySelector("[data-chord]")).not.toBeNull();

  fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

  expect(
    screen.getByRole("combobox", { name: "Search channels and people" }),
  ).toHaveValue("+");
  expect(harness.asked()).toEqual([["", "panel"]]);
  expect(run).not.toHaveBeenCalled();
  expect(dismiss).not.toHaveBeenCalled();
});

it("keeps the selected row selected when a lookup adds rows above it", () => {
  const harness = openHarness();
  const { input, openRow } = renderOpen(harness);
  const [dana, iris, music] = openRows;
  if (dana === undefined || iris === undefined || music === undefined)
    throw new Error("missing rows");
  harness.answer([iris, music], true);
  fireEvent.keyDown(input(), { key: "ArrowDown" });

  harness.answer([dana, iris, music]);
  expect(screen.getByRole("option", { name: /^#music/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(input(), { key: "Enter" });

  expect(openRow).toHaveBeenCalledWith(music);
});

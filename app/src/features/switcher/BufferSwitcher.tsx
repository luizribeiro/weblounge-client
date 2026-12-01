import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import type { ActionEntry, ActionId } from "../../actions/action-registry";
import type { OpenRow } from "../../engine/generated/OpenRow";
import type {
  BufferProjection,
  NetworkProjection,
} from "../../engine/protocol";
import { type MessageKey, t } from "../../strings";
import { Line } from "../../ui/Line";
import { OmnibarOverlay } from "../../ui/OmnibarOverlay";
import { BufferPrefix } from "../sidebar/BufferPrefix";
import { unreadBadge } from "../unread/unread-badge";
import styles from "./BufferSwitcher.module.css";
import {
  moveSwitcherSelection,
  type SwitcherBuffer,
  switcherBuffers,
  switcherKeyIntent,
} from "./buffer-switcher-model";
import { ChordHint } from "./ChordHint";
import {
  actionMode,
  modePrefix,
  modeQuery,
  type OmnibarMode,
  omnibarMode,
  openRequest,
  paletteActions,
  paletteSuffix,
  sameOpenRequest,
} from "./command-palette-model";
import { OmnibarRow } from "./OmnibarRow";
import { OpenRowOption } from "./OpenRowOption";
import { openRowKey } from "./open-row";
import type { OpenSearch } from "./open-search";

interface BufferSwitcherProps {
  readonly buffers: readonly BufferProjection[];
  readonly actions: readonly ActionEntry[];
  readonly initialMode?: OmnibarMode;
  readonly networks: readonly NetworkProjection[];
  /** The network open mode and the Jump to fallthrough search. */
  readonly openNetworkId?: number | undefined;
  readonly openSearch?: OpenSearch | undefined;
  readonly recentActionIds: readonly ActionId[];
  readonly recentBufferIds: readonly number[];
  readonly onDismiss: () => void;
  readonly onOpen: (bufferId: number) => void;
  readonly onOpenRow?: ((row: OpenRow) => void) | undefined;
  readonly onRunAction: (actionId: ActionId) => boolean;
}

interface OmnibarRows {
  readonly actions: readonly ActionEntry[];
  readonly buffers: readonly SwitcherBuffer[];
  readonly openRows: readonly OpenRow[];
}

interface ShownRows {
  readonly rows: OmnibarRows;
  /** Rows kept from an earlier query until a pending lookup answers it; they don't open. */
  readonly held: boolean;
}

const noRows: ShownRows = {
  rows: { actions: [], buffers: [], openRows: [] },
  held: false,
};

type OmnibarItem =
  | { readonly kind: "action"; readonly action: ActionEntry }
  | { readonly kind: "buffer"; readonly entry: SwitcherBuffer }
  | { readonly kind: "open"; readonly row: OpenRow };

interface ModeText {
  readonly close: MessageKey;
  readonly dialog: MessageKey;
  readonly empty: MessageKey;
  readonly input: MessageKey;
  readonly placeholder: MessageKey;
  readonly results: MessageKey;
}

const modeText: Readonly<Record<OmnibarMode, ModeText>> = {
  buffers: {
    close: "switcher.close",
    dialog: "switcher.dialog",
    empty: "switcher.empty",
    input: "switcher.input",
    placeholder: "switcher.placeholder",
    results: "switcher.results",
  },
  commands: {
    close: "palette.close",
    dialog: "palette.dialog",
    empty: "palette.empty",
    input: "palette.input",
    placeholder: "palette.placeholder",
    results: "palette.results",
  },
  open: {
    close: "open.close",
    dialog: "open.dialog",
    empty: "open.empty",
    input: "open.input",
    placeholder: "switcher.placeholder",
    results: "open.results",
  },
};

const listboxId = "omnibar-results";

export function BufferSwitcher(props: BufferSwitcherProps) {
  const [query, setQuery] = createSignal(
    modePrefix(props.initialMode ?? "buffers"),
  );
  const [selectedId, setSelectedId] = createSignal<string>();
  const mode = createMemo(() => omnibarMode(query()));
  const text = (key: keyof ModeText) => t(modeText[mode()][key]);
  const bufferResults = createMemo(() =>
    mode() === "buffers"
      ? switcherBuffers(
          props.buffers,
          props.networks,
          props.recentBufferIds,
          query(),
        )
      : [],
  );
  const actionResults = createMemo(() =>
    mode() === "commands"
      ? paletteActions(props.actions, props.recentActionIds, modeQuery(query()))
      : [],
  );
  const request = createMemo(
    () => openRequest(query(), bufferResults().length),
    undefined,
    { equals: sameOpenRequest },
  );
  const asking = () =>
    request() !== undefined &&
    props.openSearch !== undefined &&
    props.openNetworkId !== undefined;
  const openResults = () =>
    asking() ? props.openSearch?.results() : undefined;
  const looking = () => asking() && openResults()?.pending !== false;
  /** An empty list while a lookup is in flight would collapse the dialog for a frame, even on a mode switch. */
  const shown = createMemo<ShownRows>((previous) => {
    const current = {
      actions: actionResults(),
      buffers: bufferResults(),
      openRows: openResults()?.rows ?? [],
    };
    return rowCount(current) === 0 && looking()
      ? { rows: previous.rows, held: true }
      : { rows: current, held: false };
  }, noRows);
  const rows = () => shown().rows;
  const items = createMemo<readonly OmnibarItem[]>(() => {
    const { actions, buffers, openRows } = rows();
    return [
      ...actions.map((action) => ({ kind: "action" as const, action })),
      ...buffers.map((entry) => ({ kind: "buffer" as const, entry })),
      ...openRows.map((row) => ({ kind: "open" as const, row })),
    ];
  });
  const emptyShown = () => items().length === 0 && !looking();
  const status = () => {
    const count = items().length;
    if (emptyShown()) return text("empty");
    if (count === 0 || shown().held) return "";
    return t(count === 1 ? "omnibar.results.one" : "omnibar.results.many", {
      count: String(count),
    });
  };
  let restoreInvoker = true;
  /** The selection follows its row when a lookup reorders the rows, and falls back to the first. */
  const selected = () =>
    Math.max(
      0,
      items().findIndex((item) => itemId(item) === selectedId()),
    );
  const activeItem = () => items()[selected()];
  const activeDescendant = () => {
    const item = activeItem();
    return item === undefined ? undefined : itemId(item);
  };
  const isActive = (id: string) => activeDescendant() === id;

  createEffect(() => {
    const current = request();
    const networkId = props.openNetworkId;
    if (current === undefined || networkId === undefined)
      props.openSearch?.close();
    else props.openSearch?.search(networkId, current.query, current.scope);
  });
  onCleanup(() => props.openSearch?.close());
  createEffect(() => {
    const id = activeDescendant();
    if (id === undefined) return;
    queueMicrotask(() =>
      document.getElementById(id)?.scrollIntoView?.({ block: "nearest" }),
    );
  });

  const open = (entry: SwitcherBuffer) => {
    restoreInvoker = false;
    props.onOpen(entry.buffer.id);
  };
  const enter = (next: OmnibarMode) => {
    setQuery(modePrefix(next));
    setSelectedId(undefined);
  };
  const run = (action: ActionEntry) => {
    const next = actionMode(action.id);
    if (next !== undefined) return enter(next);
    if (!props.onRunAction(action.id)) return;
    restoreInvoker = false;
    props.onDismiss();
  };
  const openRow = (row: OpenRow) => {
    restoreInvoker = false;
    props.onOpenRow?.(row);
  };
  const activate = (item: OmnibarItem | undefined) => {
    if (item === undefined || shown().held) return;
    if (item.kind === "action") run(item.action);
    else if (item.kind === "buffer") open(item.entry);
    else openRow(item.row);
  };
  const select = (index: number) => {
    const item = items()[index];
    setSelectedId(item === undefined ? undefined : itemId(item));
  };
  const keydown = (event: KeyboardEvent) => {
    const intent = switcherKeyIntent(event);
    if (intent === undefined) return false;
    event.preventDefault();
    event.stopPropagation();
    if (intent === "dismiss") props.onDismiss();
    else if (intent === "open") activate(activeItem());
    else
      select(
        moveSwitcherSelection(
          selected(),
          items().length,
          intent === "next" ? 1 : -1,
        ),
      );
    return true;
  };

  return (
    <OmnibarOverlay
      activeDescendant={activeDescendant()}
      closeLabel={text("close")}
      escapeHint={t("switcher.escape")}
      inputLabel={text("input")}
      label={text("dialog")}
      listboxId={listboxId}
      onDismiss={props.onDismiss}
      onInput={(value) => {
        setQuery(value);
        setSelectedId(undefined);
      }}
      onKeyDown={keydown}
      placeholder={text("placeholder")}
      query={query()}
      shouldRestoreFocus={() => restoreInvoker}
      status={status()}
    >
      <div
        aria-busy={looking()}
        aria-label={text("results")}
        class={styles.results}
        id={listboxId}
        role="listbox"
      >
        <For each={rows().buffers}>
          {(entry) => {
            const badge = () => unreadBadge(entry.buffer);
            const id = bufferOptionId(entry.buffer.id);
            return (
              <OmnibarRow
                aria-label={optionLabel(entry, badge()?.label)}
                aria-selected={isActive(id)}
                data-buffer-id={entry.buffer.id}
                id={id}
                emphasized={entry.buffer.unread > 0}
                label={displayTitle(entry.buffer)}
                leading={<BufferPrefix buffer={entry.buffer} />}
                onClick={() => activate({ kind: "buffer", entry })}
                trailing={
                  <Show when={badge()} keyed>
                    {(current) => (
                      <Line
                        aria-label={current.label}
                        class={`${styles.badge} ${
                          current.kind === "mention" ? styles.mention : ""
                        }`}
                      >
                        {current.count}
                      </Line>
                    )}
                  </Show>
                }
                suffix={entry.network}
              />
            );
          }}
        </For>
        <For each={rows().actions}>
          {(action) => {
            const id = actionOptionId(action);
            return (
              <OmnibarRow
                aria-keyshortcuts={action.shortcut?.ariaKeyShortcuts}
                aria-selected={isActive(id)}
                id={id}
                label={action.title}
                leading=">"
                onClick={() => activate({ kind: "action", action })}
                trailing={
                  <Show when={action.shortcut} keyed>
                    {(shortcut) => <ChordHint label={shortcut.labels[0]} />}
                  </Show>
                }
                suffix={paletteSuffix(action)}
                title={action.shortcut?.labels.join(" / ")}
              />
            );
          }}
        </For>
        <For each={rows().openRows}>
          {(row) => (
            <OpenRowOption
              id={openOptionId(row)}
              onClick={() => activate({ kind: "open", row })}
              row={row}
              selected={isActive(openOptionId(row))}
            />
          )}
        </For>
        <Show when={emptyShown()}>
          <p class={styles.empty}>{text("empty")}</p>
        </Show>
      </div>
    </OmnibarOverlay>
  );
}

function rowCount(rows: OmnibarRows): number {
  return rows.actions.length + rows.buffers.length + rows.openRows.length;
}

function itemId(item: OmnibarItem): string {
  if (item.kind === "action") return actionOptionId(item.action);
  if (item.kind === "buffer") return bufferOptionId(item.entry.buffer.id);
  return openOptionId(item.row);
}

function bufferOptionId(bufferId: number): string {
  return `buffer-switcher-option-${bufferId}`;
}

function actionOptionId(action: ActionEntry): string {
  return `command-palette-option-${action.id.replaceAll(".", "-")}`;
}

function openOptionId(row: OpenRow): string {
  return `open-option-${openRowKey(row)}`;
}

function displayTitle(buffer: BufferProjection): string {
  return buffer.kind === "channel" ? buffer.title.slice(1) : buffer.title;
}

function optionLabel(item: SwitcherBuffer, badge: string | undefined): string {
  return [item.buffer.title, item.network, badge].filter(Boolean).join(", ");
}

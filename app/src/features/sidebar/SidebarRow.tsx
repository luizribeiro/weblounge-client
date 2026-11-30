import { createSignal, type JSX, onCleanup, Show } from "solid-js";
import type { BufferProjection } from "../../engine/protocol";
import { t } from "../../strings";
import {
  type ContextMenuRequest,
  contextMenuRegistry,
} from "../../ui/context-menu";
import { Line } from "../../ui/Line";
import { NotifyStateIcon } from "../notifications/NotifyStateIcon";
import {
  type NotifyMark,
  notifyMark,
} from "../notifications/notify-presentation";
import { type UnreadBadge, unreadBadge } from "../unread/unread-badge";
import { BufferPrefix } from "./BufferPrefix";
import styles from "./SidebarRow.module.css";
import { trailingSlot } from "./trailing-slot";

export interface SidebarRowProps {
  readonly buffer: BufferProjection;
  readonly active: boolean;
  readonly badgesSuppressed?: boolean;
  readonly jumpSlot?: number | undefined;
  readonly jumpHintShown?: boolean;
  readonly tabIndex: number;
  readonly onClick: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
  readonly onFocus?: JSX.EventHandler<HTMLButtonElement, FocusEvent>;
  readonly onClose?: (() => void) | undefined;
  readonly onOpenMenu?: (request: ContextMenuRequest) => void;
  readonly ref?: (element: HTMLButtonElement) => void;
}

export function SidebarRow(props: SidebarRowProps) {
  let unregisterContextSurface = () => {};
  onCleanup(() => unregisterContextSurface());
  const showBadges = () => props.badgesSuppressed !== true;
  const badge = () => (showBadges() ? unreadBadge(props.buffer) : undefined);
  const mark = () => notifyMark(props.buffer);
  const [pointerInside, setPointerInside] = createSignal(false);
  const [focusInside, setFocusInside] = createSignal(false);
  const closable = () => props.onClose !== undefined;
  const copy = () => closeCopy(props.buffer);
  const middleClickClose = {
    onAuxClick: (event: MouseEvent) => {
      if (!isMiddleButton(event)) return;
      event.preventDefault();
      if (!dragInProgress(event)) props.onClose?.();
    },
    onMouseDown: (event: MouseEvent) => {
      if (isMiddleButton(event)) event.preventDefault();
    },
  };
  const slot = () =>
    trailingSlot({
      badge: badge() !== undefined,
      closable: closable(),
      engaged: pointerInside() || focusInside(),
      hint: props.jumpHintShown === true && props.jumpSlot !== undefined,
    });
  const visibleUnread = () => (showBadges() ? props.buffer.unread : 0);
  const visibleMentions = () => (showBadges() ? props.buffer.mentions : 0);
  const name = () =>
    props.buffer.kind === "channel"
      ? props.buffer.title.slice(1)
      : props.buffer.title;
  return (
    <div
      class={`${styles.row} ${props.active ? styles.active : ""} ${
        mark() === "muted" ? styles.muted : ""
      } ${visibleUnread() > 0 ? styles.unread : ""}`}
      data-sidebar-row="true"
      data-trailing={slot()}
      onFocusIn={() => setFocusInside(true)}
      onFocusOut={(event) =>
        setFocusInside(
          event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget),
        )
      }
      onPointerEnter={() => setPointerInside(true)}
      onPointerLeave={() => setPointerInside(false)}
    >
      <button
        aria-label={rowLabel(props.buffer, badge(), mark())}
        aria-current={props.active ? "page" : undefined}
        class={styles.open}
        data-buffer-id={props.buffer.id}
        data-mentions={visibleMentions()}
        data-notify-mark={mark()}
        data-unread={visibleUnread()}
        onClick={props.onClick}
        {...middleClickClose}
        onFocus={props.onFocus}
        ref={(element) => {
          props.ref?.(element);
          unregisterContextSurface();
          unregisterContextSurface = contextMenuRegistry.register(element, {
            id: `sidebar-buffer-${props.buffer.id}`,
            kind: "chrome",
            ...(props.onOpenMenu === undefined
              ? {}
              : { openMenu: props.onOpenMenu }),
          });
        }}
        tabIndex={props.tabIndex}
        type="button"
      >
        <BufferPrefix
          buffer={props.buffer}
          class={styles.prefix}
          data-sidebar-prefix="true"
        />
        <span class={styles.name}>
          <Line
            class={styles.title}
            data-sidebar-name="true"
            title={props.buffer.title}
          >
            {name()}
          </Line>
          <Show when={mark()} keyed>
            {(shown) => <NotifyStateIcon class={styles.mark} state={shown} />}
          </Show>
        </span>
        <span class={styles.slot} data-sidebar-slot="true">
          {badge() !== undefined && (
            <Line
              aria-label={badge()?.label}
              class={`${styles.badge} ${badgeKindClass[badge()?.kind ?? "unread"]}`}
              data-badge-kind={badge()?.kind}
              role="status"
            >
              {badge()?.count}
            </Line>
          )}
          {props.jumpSlot !== undefined && (
            <span
              aria-hidden="true"
              class={styles.hint}
              data-jump-hint={props.jumpSlot}
            />
          )}
        </span>
      </button>
      {closable() && (
        <button
          aria-label={copy().label}
          class={styles.close}
          data-sidebar-close="true"
          onClick={props.onClose}
          {...middleClickClose}
          tabIndex={-1}
          title={copy().tooltip}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 12 12">
            <path d="m3 3 6 6M9 3 3 9" />
          </svg>
        </button>
      )}
    </div>
  );
}

const badgeKindClass = {
  mention: styles.mention,
  quiet: styles.quiet,
  unread: "",
} as const;

function isMiddleButton(event: MouseEvent): boolean {
  return event.button === 1;
}

function dragInProgress(event: MouseEvent): boolean {
  return event.buttons !== 0;
}

function closeCopy(buffer: BufferProjection): {
  readonly label: string;
  readonly tooltip: string;
} {
  if (buffer.kind === "channel") {
    // Name lookups (Playwright getByRole, screen-reader find) substring-match, so a × named after the channel would shadow its row.
    const leave = t("cmd.part.menu");
    return { label: leave, tooltip: leave };
  }
  return {
    label: t("sidebar.close_conversation", { title: buffer.title }),
    tooltip: t("cmd.close.menu"),
  };
}

function rowLabel(
  buffer: BufferProjection,
  badge: UnreadBadge | undefined,
  mark: NotifyMark | undefined,
): string {
  const presence = buffer.peer_presence;
  const title = rowTitleLabel(buffer);
  const label = [badge?.label, spokenMark(mark, badge)].reduce<string>(
    (named, part) =>
      part === undefined
        ? named
        : t("sidebar.row_label", { title: named, badge: part }),
    title,
  );
  return presence === undefined
    ? label
    : t("sidebar.row_presence_label", {
        label,
        presence: t(`sidebar.presence.${presence}`),
      });
}

/** The row's mark in words, unless its quiet badge already says "muted". */
function spokenMark(
  mark: NotifyMark | undefined,
  badge: UnreadBadge | undefined,
): string | undefined {
  if (mark === undefined || (mark === "muted" && badge?.kind === "quiet"))
    return undefined;
  return t(`sidebar.notify_mark.${mark}`);
}

function rowTitleLabel(buffer: BufferProjection): string {
  return buffer.peer_bot === true
    ? t("sidebar.row_bot_label", {
        title: buffer.title,
        bot: t("common.bot_icon"),
      })
    : buffer.title;
}

import {
  type Component,
  createEffect,
  createSignal,
  For,
  type JSX,
  onCleanup,
  Show,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import type { BufferProjection } from "../../engine/protocol";
import { nickColor } from "../../features/conversation/nick-color";
import { unreadBadge } from "../../features/unread/unread-badge";
import { claimHorizontalTouchMove } from "../../platform/touch-move-lock";
import { type MessageKey, t } from "../../strings";
import { formatTime } from "../../ui/format-time";
import { AtIcon } from "../../ui/icons/AtIcon";
import { BellIcon } from "../../ui/icons/BellIcon";
import { BellOffIcon } from "../../ui/icons/BellOffIcon";
import { CloseIcon } from "../../ui/icons/CloseIcon";
import { LeaveIcon } from "../../ui/icons/LeaveIcon";
import { ReadIcon } from "../../ui/icons/ReadIcon";
import { Line } from "../../ui/Line";
import { longPressMilliseconds } from "../../ui/long-press";
import { PresenceMark } from "../../ui/PresenceMark";
import {
  type PointerSample,
  recentPointerSamples,
  releaseVelocityX,
} from "../../ui/release-velocity";
import { type ChatSwipeAction, chatSwipeActions } from "./chat-actions";
import styles from "./MobileChatRow.module.css";
import { chatRowLabel, rowNotifyMark } from "./mobile-notify";
import {
  beginMobileRowSwipe,
  cancelledMobileRowSwipe,
  type MobileRowSwipeState,
  mobileRowRevealWidth,
  moveMobileRowSwipe,
  releaseMobileRowSwipe,
} from "./mobile-row-swipe";

interface MobileChatRowProps {
  readonly buffer: BufferProjection;
  readonly networkLabel?: string | undefined;
  readonly previews: boolean;
  readonly onOpen: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
  readonly onPressStart?:
    | JSX.EventHandler<HTMLDivElement, PointerEvent>
    | undefined;
  readonly revealed?: boolean | undefined;
  readonly onReveal?: (() => void) | undefined;
  readonly onReset?: (() => void) | undefined;
  readonly onMarkRead?: (() => void) | undefined;
  readonly onToggleMute?: (() => void) | undefined;
  readonly onRequestClose?: (() => void) | undefined;
  readonly onRequestActions?:
    | ((rect: DOMRect, invoker: HTMLButtonElement) => void)
    | undefined;
}

export function MobileChatRow(props: MobileChatRowProps) {
  let wrapper: HTMLDivElement | undefined;
  let rowButton: HTMLButtonElement | undefined;
  let pointerId: number | undefined;
  let swipe: MobileRowSwipeState = { phase: "idle", revealed: false };
  let longPressTimer: number | undefined;
  let samples: readonly PointerSample[] = [];
  let releaseTouchMove: (() => void) | undefined;
  let suppressClick = false;
  const [offset, setOffset] = createSignal(0);
  const [dragging, setDragging] = createSignal(false);
  const [revealed, setRevealed] = createSignal(false);
  const actions = () => chatSwipeActions(props.buffer);
  const revealWidth = () => mobileRowRevealWidth(actions().length);
  const runAction = (action: ChatSwipeAction) => {
    if (action === "read") props.onMarkRead?.();
    else if (action === "mute" || action === "unmute") props.onToggleMute?.();
    else props.onRequestClose?.();
  };
  const clearLongPress = () => {
    if (longPressTimer !== undefined) window.clearTimeout(longPressTimer);
    longPressTimer = undefined;
  };
  const endPointer = () => {
    clearLongPress();
    pointerId = undefined;
    releaseTouchMove?.();
    releaseTouchMove = undefined;
  };
  const settle = (endpoint: "reveal" | "reset") => {
    setDragging(false);
    setRevealed(endpoint === "reveal");
    setOffset(endpoint === "reveal" ? revealWidth() : 0);
    swipe = { phase: "idle", revealed: endpoint === "reveal" };
    if (endpoint === "reveal") props.onReveal?.();
    else props.onReset?.();
  };
  const cancelGesture = () => {
    if (pointerId === undefined) return;
    endPointer();
    settle(cancelledMobileRowSwipe(swipe));
  };
  const requestActions = () => {
    if (rowButton === undefined) return;
    props.onRequestActions?.(
      wrapper?.getBoundingClientRect() ?? new DOMRect(),
      rowButton,
    );
  };
  createEffect(() => {
    if (dragging()) return;
    const next = props.revealed === true;
    setRevealed(next);
    setOffset(next ? revealWidth() : 0);
  });
  const onVisibility = () => {
    if (document.visibilityState === "hidden") cancelGesture();
  };
  document.addEventListener("visibilitychange", onVisibility);
  onCleanup(() => {
    endPointer();
    document.removeEventListener("visibilitychange", onVisibility);
  });

  const badge = () => unreadBadge(props.buffer);
  const mark = () => rowNotifyMark(props.buffer);
  const message = () => props.buffer.last_message;
  const activityTime = () =>
    props.buffer.last_activity_ms ??
    message()?.server_time_ms ??
    message()?.received_at_ms;
  const visiblePreview = () => props.buffer.preview ?? "";
  return (
    <div
      class={styles.wrapper}
      data-mobile-row-wrapper={props.buffer.id}
      data-swipe-state={
        dragging() ? "dragging" : revealed() ? "revealed" : "closed"
      }
      onLostPointerCapture={cancelGesture}
      onPointerCancel={cancelGesture}
      onPointerDown={(event) => {
        if (event.isPrimary === false || event.button !== 0) return;
        props.onPressStart?.(event);
        pointerId = event.pointerId;
        samples = [{ time: event.timeStamp, x: event.clientX }];
        swipe = beginMobileRowSwipe(
          event.clientX,
          event.clientY,
          revealed(),
          revealWidth(),
        );
        clearLongPress();
        if (!revealed()) {
          // wait-ok: this is the product's fixed long-press recognition window.
          longPressTimer = window.setTimeout(() => {
            longPressTimer = undefined;
            if (pointerId === undefined || swipe.phase !== "tracking") return;
            suppressClick = true;
            endPointer();
            settle("reset");
            requestActions();
          }, longPressMilliseconds);
        }
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== pointerId) return;
        const next = moveMobileRowSwipe(swipe, event.clientX, event.clientY);
        swipe = next;
        if (next.phase === "cancelled") {
          clearLongPress();
          return;
        }
        if (next.phase !== "dragging") return;
        clearLongPress();
        event.preventDefault();
        releaseTouchMove ??= claimHorizontalTouchMove(event.currentTarget);
        setDragging(true);
        setOffset(next.offset);
        samples = recentPointerSamples(samples, event.clientX, event.timeStamp);
      }}
      onPointerUp={(event) => {
        if (event.pointerId !== pointerId) return;
        endPointer();
        const result = releaseMobileRowSwipe(
          swipe,
          releaseVelocityX(samples, event.clientX, event.timeStamp),
        );
        if (result === "tap") {
          if (revealed() && !isRowAction(event.target)) {
            suppressClick = true;
            settle("reset");
          }
          return;
        }
        suppressClick = true;
        settle(result);
      }}
      ref={wrapper}
      style={{ "--wl-mobile-row-offset": `${offset()}px` }}
    >
      <span
        aria-hidden={!revealed() || undefined}
        class={styles.actions}
        data-mobile-row-actions="true"
        inert={!revealed()}
      >
        <For each={actions()}>
          {(action) => (
            <button
              class={actionClass[action]}
              data-swipe-action={action}
              onClick={() => {
                settle("reset");
                runAction(action);
              }}
              type="button"
            >
              <Dynamic
                class={styles.actionIcon}
                component={actionIcons[action]}
              />
              {t(actionLabels[action])}
            </button>
          )}
        </For>
      </span>
      <button
        aria-haspopup="dialog"
        aria-label={chatRowLabel(props.buffer.title, badge(), mark())}
        class={styles.row}
        data-buffer-id={props.buffer.id}
        data-notify-mark={mark()}
        onClick={(event) => {
          if (suppressClick) {
            suppressClick = false;
            event.preventDefault();
            return;
          }
          props.onOpen(event);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          requestActions();
        }}
        onKeyDown={(event) => {
          if (
            event.key !== "ContextMenu" &&
            !(event.shiftKey && event.key === "F10")
          )
            return;
          event.preventDefault();
          requestActions();
        }}
        ref={rowButton}
        type="button"
      >
        <span
          aria-hidden="true"
          class={styles.avatar}
          data-nick-color-index={props.buffer.nick_color_index}
          style={
            props.buffer.kind === "direct" &&
            props.buffer.nick_color_index !== undefined
              ? { color: nickColor(props.buffer.nick_color_index) }
              : undefined
          }
        >
          {props.buffer.kind === "channel"
            ? "#"
            : props.buffer.title.slice(0, 1).toUpperCase()}
          {props.buffer.kind === "direct" &&
            (props.buffer.peer_bot === true ||
              props.buffer.peer_presence !== undefined) && (
              <span class={styles.presence} data-mobile-presence="true">
                <PresenceMark
                  bot={props.buffer.peer_bot === true}
                  presence={props.buffer.peer_presence}
                />
              </span>
            )}
        </span>
        <span class={styles.content}>
          <span class={styles.heading}>
            <Line class={styles.title}>{props.buffer.title}</Line>
            <Show when={mark()} keyed>
              {(shown) =>
                shown === "muted" ? (
                  <BellOffIcon class={styles.mark} />
                ) : (
                  <AtIcon class={styles.mark} />
                )
              }
            </Show>
            {props.networkLabel !== undefined && (
              <Line class={styles.network}>{props.networkLabel}</Line>
            )}
            {activityTime() !== undefined && (
              <time class={styles.time} dateTime={dateTime(activityTime())}>
                {formatTime(activityTime() ?? 0)}
              </time>
            )}
          </span>
          {props.previews && visiblePreview() !== "" && (
            <span class={styles.detail}>
              <Line class={styles.preview}>{visiblePreview()}</Line>
            </span>
          )}
        </span>
        {badge() !== undefined && (
          <span
            aria-label={badge()?.label}
            class={`${styles.badge} ${badgeKindClass[badge()?.kind ?? "unread"]}`}
            data-badge-kind={badge()?.kind}
            role="status"
          >
            {badge()?.count}
          </span>
        )}
      </button>
    </div>
  );
}

const actionLabels = {
  read: "mobile.action.read",
  mute: "notify.mute",
  unmute: "notify.unmute",
  leave: "mobile.action.leave",
  close: "mobile.action.close",
} as const satisfies Record<ChatSwipeAction, MessageKey>;

const actionIcons = {
  read: ReadIcon,
  mute: BellOffIcon,
  unmute: BellIcon,
  leave: LeaveIcon,
  close: CloseIcon,
} as const satisfies Record<
  ChatSwipeAction,
  Component<{ readonly class?: string | undefined }>
>;

const actionClass: Readonly<Record<ChatSwipeAction, string | undefined>> = {
  read: styles.readAction,
  mute: styles.muteAction,
  unmute: styles.muteAction,
  leave: styles.closeAction,
  close: styles.closeAction,
};

const badgeKindClass = {
  mention: styles.mention,
  quiet: styles.quiet,
  unread: "",
} as const;

function isRowAction(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("[data-mobile-row-actions]") !== null
  );
}

function dateTime(milliseconds = 0): string {
  return new Date(milliseconds).toISOString();
}

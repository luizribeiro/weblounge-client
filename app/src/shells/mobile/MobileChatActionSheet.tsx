import { type Component, For, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import type { BufferProjection } from "../../engine/protocol";
import { t } from "../../strings";
import { BellIcon } from "../../ui/icons/BellIcon";
import { BellOffIcon } from "../../ui/icons/BellOffIcon";
import { CloseIcon } from "../../ui/icons/CloseIcon";
import { LeaveIcon } from "../../ui/icons/LeaveIcon";
import { ReadIcon } from "../../ui/icons/ReadIcon";
import { MobileSheet } from "../../ui/MobileSheet";
import { type ChatSheetAction, chatSheetActions } from "./chat-actions";
import styles from "./MobileChatActionSheet.module.css";
import { MobileChatRow } from "./MobileChatRow";
import { notifyStateLabel } from "./mobile-notify";

interface MobileChatActionSheetProps {
  readonly buffer: BufferProjection;
  readonly networkLabel?: string | undefined;
  readonly rowRect: DOMRect;
  readonly onDismiss: () => void;
  readonly onMarkRead: () => void;
  readonly onToggleMute: (buffer: BufferProjection) => void;
  readonly onOpenNotifications: (buffer: BufferProjection) => void;
  readonly onRequestClose: () => void;
}

const icons = {
  read: ReadIcon,
  mute: BellOffIcon,
  unmute: BellIcon,
  notifications: BellIcon,
  leave: LeaveIcon,
  close: CloseIcon,
} as const satisfies Record<
  ChatSheetAction,
  Component<{ readonly class?: string | undefined }>
>;

export function MobileChatActionSheet(props: MobileChatActionSheetProps) {
  const run = (action: () => void) => {
    action();
    props.onDismiss();
  };
  const label = (action: ChatSheetAction): string => {
    const title = props.buffer.title;
    switch (action) {
      case "read":
        return t("action.mark_read");
      case "mute":
        return t("notify.mute");
      case "unmute":
        return t("notify.unmute");
      case "notifications":
        return t("settings.notifications");
      case "leave":
        return t("mobile.leave_target", { title });
      case "close":
        return t("mobile.close_target", { title });
    }
  };
  const handler = (action: ChatSheetAction): (() => void) => {
    switch (action) {
      case "read":
        return props.onMarkRead;
      case "mute":
      case "unmute":
        return () => props.onToggleMute(props.buffer);
      case "notifications":
        return () => props.onOpenNotifications(props.buffer);
      case "leave":
      case "close":
        return props.onRequestClose;
    }
  };
  return (
    <MobileSheet
      floating={
        <div
          aria-hidden="true"
          class={styles.lifted}
          data-mobile-lifted-row
          inert
          style={{
            left: `${props.rowRect.left}px`,
            top: `${props.rowRect.top}px`,
            width: `${props.rowRect.width}px`,
          }}
        >
          <MobileChatRow
            buffer={props.buffer}
            networkLabel={props.networkLabel}
            onOpen={() => {}}
            previews={true}
          />
        </div>
      }
      label={t("mobile.actions_for", { title: props.buffer.title })}
      onDismiss={props.onDismiss}
    >
      <div class={styles.group}>
        <For each={chatSheetActions(props.buffer)}>
          {(action, index) => (
            <button
              data-chat-action={action}
              data-initial-focus={index() === 0 || undefined}
              data-tone={
                action === "leave" || action === "close" ? "danger" : undefined
              }
              onClick={() => run(handler(action))}
              type="button"
            >
              <Dynamic class={styles.icon} component={icons[action]} />
              <span class={styles.label}>{label(action)}</span>
              <Show when={action === "notifications" && props.buffer.notify}>
                {(notify) => (
                  <>
                    {" "}
                    <span class={styles.value}>
                      {notifyStateLabel(notify())}
                      <span aria-hidden="true"> ›</span>
                    </span>
                  </>
                )}
              </Show>
            </button>
          )}
        </For>
      </div>
      <button class={styles.cancel} onClick={props.onDismiss} type="button">
        {t("common.cancel")}
      </button>
    </MobileSheet>
  );
}

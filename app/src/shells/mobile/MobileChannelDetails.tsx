import { Show } from "solid-js";
import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import { t } from "../../strings";
import { MobileSheet } from "../../ui/MobileSheet";
import styles from "./MobileChannelDetails.module.css";
import { notifyStateLabel } from "./mobile-notify";

interface MobileChannelDetailsProps {
  readonly title: string;
  readonly onDismiss: () => void;
  readonly onLeave: () => void;
  readonly onMembers: () => void;
  /** Absent until the network's rules load. */
  readonly notify?: ConversationNotify | undefined;
  readonly onNotifications: () => void;
}

export function MobileChannelDetails(props: MobileChannelDetailsProps) {
  return (
    <MobileSheet
      label={t("mobile.details_for", { title: props.title })}
      onDismiss={props.onDismiss}
    >
      <span aria-hidden="true" class={styles.grabber} />
      <h2 class={styles.title}>{props.title}</h2>
      <button
        class={styles.item}
        data-initial-focus
        onClick={() => {
          props.onMembers();
          props.onDismiss();
        }}
        type="button"
      >
        <span>{t("members.label")}</span>
        <span aria-hidden="true">›</span>
      </button>
      <Show when={props.notify}>
        {(notify) => (
          <button
            class={styles.item}
            onClick={() => {
              props.onNotifications();
              props.onDismiss();
            }}
            type="button"
          >
            <span>{t("settings.notifications")}</span>{" "}
            <span>
              {notifyStateLabel(notify())}
              <span aria-hidden="true"> ›</span>
            </span>
          </button>
        )}
      </Show>
      <button
        class={styles.leave}
        onClick={() => {
          props.onLeave();
          props.onDismiss();
        }}
        type="button"
      >
        {t("cmd.part.menu")}
      </button>
    </MobileSheet>
  );
}

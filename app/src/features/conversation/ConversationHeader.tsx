import { type JSX, Show } from "solid-js";
import type { BufferSyncPresentation } from "../../engine/buffer-sync";
import type { PeerPresence } from "../../engine/protocol";
import { t } from "../../strings";
import { Line } from "../../ui/Line";
import { NotifyBell } from "../notifications/NotifyBell";
import type { BellView } from "../notifications/notify-menu";
import styles from "./ConversationHeader.module.css";
import { ConversationTitle } from "./ConversationTitle";
import { DirectPresence } from "./DirectPresence";

interface ConversationHeaderProps {
  readonly title: string;
  readonly sync: () => BufferSyncPresentation;
  readonly topic?: string | undefined;
  readonly peer?:
    | {
        readonly presence: PeerPresence | undefined;
        readonly sinceMs?: number | undefined;
        readonly bot: boolean;
      }
    | undefined;
  readonly sidebarTooltip: string;
  readonly membersTooltip: string;
  readonly memberCount?: number | undefined;
  readonly membersPressed?: boolean | undefined;
  readonly bell?: BellView | undefined;
  readonly dragRegion?: "deep" | undefined;
  readonly windowControlsInset?: boolean | undefined;
  readonly onToggleSidebar: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
  readonly onToggleMembers: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
}

export function ConversationHeader(props: ConversationHeaderProps) {
  return (
    <header
      class={styles.header}
      data-main-header="true"
      data-tauri-drag-region={props.dragRegion}
      data-window-controls-inset={props.windowControlsInset || undefined}
    >
      <button
        aria-label={t("conversation.toggle_sidebar")}
        class={styles.iconButton}
        onClick={props.onToggleSidebar}
        title={props.sidebarTooltip}
        type="button"
      >
        <span aria-hidden="true">☰</span>
      </button>
      <div class={styles.identity}>
        <ConversationTitle
          class={styles.title}
          sync={props.sync}
          title={props.title}
        />
        {props.topic !== undefined && props.topic !== "" && (
          <Line class={styles.topic}>{props.topic}</Line>
        )}
        <DirectPresence
          bot={props.peer?.bot === true}
          class={styles.topic}
          presence={props.peer?.presence}
          sinceMs={props.peer?.sinceMs}
        />
      </div>
      <Show when={props.bell}>
        {(bell) => (
          <NotifyBell
            class={styles.iconButton}
            menuLabel={bell().menuLabel}
            sections={bell().sections}
            state={bell().state}
          />
        )}
      </Show>
      {props.memberCount !== undefined && (
        <button
          aria-label={t("conversation.toggle_members")}
          aria-pressed={props.membersPressed ?? false}
          class={`${styles.iconButton} ${styles.memberButton}`}
          onClick={props.onToggleMembers}
          title={props.membersTooltip}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="9" cy="8" r="3" />
            <path d="M3.5 18c.5-3.2 2.3-5 5.5-5s5 1.8 5.5 5" />
            <circle cx="17" cy="9" r="2.4" />
            <path d="M15.4 14.1c2.9-.7 4.6.6 5.1 3.4" />
          </svg>
          <span>{formatMemberCount(props.memberCount)}</span>
        </button>
      )}
    </header>
  );
}

// Solid can re-run the count text with a DM's props once before the guard
// that removes the button re-runs, so the formatter must accept no count.
function formatMemberCount(count: number | undefined): string {
  return count?.toLocaleString("en-US") ?? "";
}

import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { BufferProjection } from "../../engine/protocol";
import type { UnreadBadge } from "../../features/unread/unread-badge";
import { t } from "../../strings";

/** The mark after a chat row's name: a crossed-out bell, or @ for a channel on Mentions only. */
export type RowNotifyMark = "muted" | "mentions";

export function rowNotifyMark(
  buffer: Pick<BufferProjection, "notify">,
): RowNotifyMark | undefined {
  if (buffer.notify?.muted === true) return "muted";
  return buffer.notify?.set === "mentions" ? "mentions" : undefined;
}

/** The row's name says how it notifies, unless its badge already says it is muted. */
export function chatRowLabel(
  title: string,
  badge: UnreadBadge | undefined,
  mark: RowNotifyMark | undefined,
): string {
  const badged =
    badge === undefined
      ? title
      : t("sidebar.row_label", { title, badge: badge.label });
  return mark === undefined || (mark === "muted" && badge?.kind === "quiet")
    ? badged
    : t("sidebar.row_label", {
        title: badged,
        badge: t(`sidebar.notify_mark.${mark}`),
      });
}

/** A channel's own level, or Default while it follows its network. */
export function notifyChoiceLabel(level: NotifyLevel | null): string {
  return level === null ? t("notify.default") : t(`notify.level.${level}`);
}

/** Muted, or else the channel's own level or Default. */
export function notifyStateLabel(
  notify: Pick<ConversationNotify, "set" | "muted">,
): string {
  return notify.muted ? t("notify.state.muted") : notifyChoiceLabel(notify.set);
}

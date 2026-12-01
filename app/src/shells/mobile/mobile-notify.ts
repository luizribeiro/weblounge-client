import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { NotifyMark } from "../../features/notifications/notify-presentation";
import type { UnreadBadge } from "../../features/unread/unread-badge";
import { conversationLevelLabel } from "../../notify/notify-levels";
import { t } from "../../strings";

/** The row's name says how it notifies, unless its badge already says it is muted. */
export function chatRowLabel(
  title: string,
  badge: UnreadBadge | undefined,
  mark: NotifyMark | undefined,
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
  return level === null ? t("notify.default") : conversationLevelLabel(level);
}

/** Muted, or else the channel's own level or Default. */
export function notifyStateLabel(
  notify: Pick<ConversationNotify, "set" | "muted">,
): string {
  return notify.muted
    ? conversationLevelLabel("muted")
    : notifyChoiceLabel(notify.set);
}

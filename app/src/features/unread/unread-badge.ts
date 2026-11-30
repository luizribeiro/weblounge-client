import type { BufferProjection } from "../../engine/protocol";
import { t } from "../../strings";

export type UnreadBadgeKind = "mention" | "quiet" | "unread";

export interface UnreadBadge {
  readonly count: string;
  readonly kind: UnreadBadgeKind;
  readonly label: string;
}

const badgeLabels = {
  mention: "sidebar.unread_mentions",
  quiet: "sidebar.unread_muted",
  unread: "sidebar.unread",
} as const satisfies Record<UnreadBadgeKind, string>;

export function badgeCountLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export function unreadBadge(
  buffer: Pick<BufferProjection, "mentions" | "unread" | "quiet">,
): UnreadBadge | undefined {
  if (buffer.unread === 0) return undefined;
  const count = badgeCountLabel(buffer.unread);
  const kind = badgeKind(buffer);
  return { count, kind, label: t(badgeLabels[kind], { count }) };
}

function badgeKind(
  buffer: Pick<BufferProjection, "mentions" | "quiet">,
): UnreadBadgeKind {
  if (buffer.mentions > 0) return "mention";
  return buffer.quiet === true ? "quiet" : "unread";
}

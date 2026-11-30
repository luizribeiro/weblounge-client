import type { NotifyLevel } from "../engine/generated/NotifyLevel";
import { type MessageKey, t } from "../strings";

/** Every level, in the order each control offers them. */
export const NOTIFY_LEVELS: readonly NotifyLevel[] = [
  "every",
  "mentions",
  "nothing",
];

const conversationLabels = {
  every: "notify.level.every",
  mentions: "notify.level.mentions",
  nothing: "notify.level.nothing",
  muted: "notify.level.muted",
} as const satisfies Record<NotifyLevel | "muted", MessageKey>;

/** What a conversation notifies about: its level, or that it is muted. */
export function conversationLevelLabel(level: NotifyLevel | "muted"): string {
  return t(conversationLabels[level]);
}

/**
 * What a network notifies about. Its Mentions level also covers direct messages, so it
 * says so, briefly where a control is too narrow for that.
 */
export function networkLevelLabel(level: NotifyLevel, short = false): string {
  if (level !== "mentions") return conversationLevelLabel(level);
  return t(short ? "notify.level.mentions_short" : "notify.level.mentions_dms");
}

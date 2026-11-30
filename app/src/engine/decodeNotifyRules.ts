import { isOneOf, isRecord } from "./decode-primitives";
import type { ConversationNotify } from "./generated/ConversationNotify";
import type { NotifyLevel } from "./generated/NotifyLevel";

const NOTIFY_LEVELS: readonly NotifyLevel[] = ["every", "mentions", "nothing"];

export function decodeConversationNotify(
  value: unknown,
): ConversationNotify | undefined {
  if (
    !isRecord(value) ||
    !isOneOf(value.effective, NOTIFY_LEVELS) ||
    !(value.set === null || isOneOf(value.set, NOTIFY_LEVELS)) ||
    typeof value.muted !== "boolean"
  ) {
    return undefined;
  }
  return { effective: value.effective, set: value.set, muted: value.muted };
}

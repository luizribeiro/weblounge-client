import { NOTIFY_LEVELS } from "../../engine/decodeNotifyRules";
import type { ConversationNotify } from "../../engine/generated/ConversationNotify";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { BufferProjection } from "../../engine/protocol";
import { t } from "../../strings";
import type { ContextMenuItem } from "../../ui/ContextMenu";

/** How a conversation notifies at a glance: muted, or the level that applies to it. */
export type NotifyState = "muted" | NotifyLevel;

/** A channel's own level, or "default" to follow its network. */
export type NotifyChoice = NotifyLevel | "default";

/** The mark a sidebar row shows after its name. */
export type NotifyMark = "muted" | "mentions";

interface NotifiedConversation {
  readonly kind: BufferProjection["kind"];
  readonly notify: ConversationNotify;
}

/** A direct message has no level: it notifies about every message unless its network says nothing. */
export function notifyState(conversation: NotifiedConversation): NotifyState {
  const { notify } = conversation;
  if (notify.muted) return "muted";
  if (conversation.kind === "direct")
    return notify.effective === "nothing" ? "nothing" : "every";
  return notify.effective;
}

export function notifyMark(
  buffer: Pick<BufferProjection, "notify">,
): NotifyMark | undefined {
  if (buffer.notify?.muted === true) return "muted";
  return buffer.notify?.set === "mentions" ? "mentions" : undefined;
}

export function notifyStateLabel(state: NotifyState): string {
  return state === "muted"
    ? t("notify.state.muted")
    : t(`notify.level.${state}`);
}

export function bellLabel(state: NotifyState): string {
  return t("notify.bell", { state: notifyStateLabel(state) });
}

/** Default, naming the network's level, then each level, the channel's own one checked. */
export function levelMenuItems(
  notify: ConversationNotify,
  choose: (choice: NotifyChoice) => void,
): readonly ContextMenuItem[] {
  return [
    {
      id: "notify.default",
      label: t("notify.default"),
      detail: t(`notify.level.${notify.network}`),
      checked: notify.set === null,
      onSelect: () => choose("default"),
    },
    ...NOTIFY_LEVELS.map((level) => ({
      id: `notify.${level}`,
      label: t(`notify.level.${level}`),
      checked: notify.set === level,
      onSelect: () => choose(level),
    })),
  ];
}

import type { BufferProjection } from "../../engine/protocol";

/** What a phone chat row's swipe reveals, in order. */
export type ChatSwipeAction = "read" | "mute" | "unmute" | "leave" | "close";

type ChatConversation = Pick<BufferProjection, "kind" | "notify">;

/**
 * Read · Mute · Leave, as N6 orders them. A DM closes and a channel leaves; neither happens
 * until its button is tapped (F55).
 */
export function chatSwipeActions(
  buffer: ChatConversation,
): readonly ChatSwipeAction[] {
  return [
    "read",
    ...muteAction(buffer),
    buffer.kind === "channel" ? "leave" : "close",
  ];
}

/** What a phone chat row's long-press sheet lists, in order. */
export type ChatSheetAction = ChatSwipeAction | "notifications";

/** The swipe's actions, with a channel's Notifications page before Leave; a DM has only Mute. */
export function chatSheetActions(
  buffer: ChatConversation,
): readonly ChatSheetAction[] {
  const actions = chatSwipeActions(buffer);
  if (buffer.kind !== "channel" || buffer.notify === undefined) return actions;
  return [...actions.slice(0, -1), "notifications", ...actions.slice(-1)];
}

/** Mute waits for the network's rules: until they load there is nothing to change. */
function muteAction(buffer: ChatConversation): readonly ("mute" | "unmute")[] {
  if (buffer.notify === undefined) return [];
  const action = buffer.notify.muted ? "unmute" : "mute";
  return [action];
}

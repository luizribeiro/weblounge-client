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

/** Mute waits for the network's rules: until they load there is nothing to change. */
function muteAction(buffer: ChatConversation): readonly ("mute" | "unmute")[] {
  if (buffer.notify === undefined) return [];
  const action = buffer.notify.muted ? "unmute" : "mute";
  return [action];
}

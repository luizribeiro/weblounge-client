import type { BufferProjection } from "../../engine/protocol";

/** What a phone chat row's swipe reveals, in order. */
export type ChatSwipeAction = "read" | "leave" | "close";

type ChatConversation = Pick<BufferProjection, "kind">;

/** A DM closes and a channel leaves; neither happens until its button is tapped (F55). */
export function chatSwipeActions(
  buffer: ChatConversation,
): readonly ChatSwipeAction[] {
  return ["read", buffer.kind === "channel" ? "leave" : "close"];
}

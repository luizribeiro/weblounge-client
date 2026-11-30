import type { BufferProjection, NetworkProjection } from "../engine/protocol";
import type { ActionContext } from "./action-registry";

/** What an action needs to know about the conversation it acts on. */
export function conversationContext(
  buffer: Pick<BufferProjection, "notify" | "title"> | undefined,
): Pick<ActionContext, "currentNotify" | "currentTitle"> {
  return buffer === undefined
    ? {}
    : { currentNotify: buffer.notify, currentTitle: buffer.title };
}

/** The context of an action aimed at one conversation, which need not be the focused one. */
export function targetContext(
  base: ActionContext,
  target: BufferProjection,
  networks: readonly NetworkProjection[],
): ActionContext {
  return {
    ...base,
    ...conversationContext(target),
    connected: networks.some(
      (network) =>
        network.id === target.network_id && network.state === "online",
    ),
    currentBufferKind: target.kind,
    targetBufferId: target.id,
    targetNetworkId: target.network_id,
    targetUnread: target.unread > 0,
  };
}

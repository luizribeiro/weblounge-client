import type { NetworkId } from "../../engine/generated/NetworkId";
import type { NotifyChange } from "../../engine/generated/NotifyChange";
import type { NotifyConversation } from "../../engine/generated/NotifyConversation";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { NotifySource } from "../../engine/generated/NotifySource";
import type { BufferProjection } from "../../engine/protocol";
import {
  type NetworkNotify,
  networkLevel,
} from "../../features/settings/notify-settings";

/** The conversation a Notifications page is about, open here or not (a closed DM keeps its exception, N8). */
export interface NotifyTarget {
  readonly networkId: NetworkId;
  readonly conversation: NotifyConversation;
}

/** What the page shows, and how a choice reaches the engine. */
export interface NotifySubject {
  readonly networkId: NetworkId;
  readonly kind: NotifyConversation["kind"];
  readonly title: string;
  /** Its own level; null while it follows the network, and always for a DM. */
  readonly level: NotifyLevel | null;
  readonly muted: boolean;
  readonly networkLevel: NotifyLevel;
  readonly source: NotifySource;
  readonly conversation: NotifyConversation;
}

export type NotifyPick =
  | { readonly kind: "level"; readonly level: NotifyLevel | null }
  | { readonly kind: "mute"; readonly muted: boolean };

/** A buffer's page, once its network's rules have loaded. */
export function bufferTarget(
  buffer: BufferProjection,
): NotifyTarget | undefined {
  return buffer.notify === undefined
    ? undefined
    : {
        networkId: buffer.network_id,
        conversation: buffer.notify.conversation,
      };
}

/**
 * The rules list every conversation that differs from its network, so one they don't list
 * follows it. An open buffer only lends its display name.
 */
export function notifySubject(
  { networkId, conversation }: NotifyTarget,
  buffers: readonly BufferProjection[],
  networks: readonly NetworkNotify[],
): NotifySubject | undefined {
  const network = networks.find(
    (candidate) => candidate.networkId === networkId,
  );
  if (network === undefined) return undefined;
  const exception = network.rules.exceptions.find((candidate) =>
    sameConversation(candidate.conversation, conversation),
  );
  const buffer = buffers.find(
    (candidate) =>
      candidate.network_id === networkId &&
      candidate.notify !== undefined &&
      sameConversation(candidate.notify.conversation, conversation),
  );
  return {
    networkId,
    kind: conversation.kind,
    title: buffer?.title ?? conversationName(conversation),
    level: exception?.level ?? null,
    muted: exception?.muted ?? false,
    networkLevel: networkLevel(network.rules),
    source: network.rules.source,
    conversation,
  };
}

export function pickChange(
  { conversation }: NotifySubject,
  pick: NotifyPick,
): NotifyChange {
  return pick.kind === "level"
    ? { kind: "conversation_level", conversation, level: pick.level }
    : { kind: "mute", conversation, muted: pick.muted };
}

function sameConversation(
  a: NotifyConversation,
  b: NotifyConversation,
): boolean {
  return a.kind === b.kind && conversationName(a) === conversationName(b);
}

function conversationName(conversation: NotifyConversation): string {
  return conversation.kind === "channel"
    ? conversation.name
    : conversation.nick;
}

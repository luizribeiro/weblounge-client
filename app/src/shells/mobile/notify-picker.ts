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

/**
 * The conversation a Notifications page is about: an open buffer, or an exception Settings
 * lists, which may name a conversation that isn't open here (a closed DM keeps its, N8).
 */
export type NotifyTarget =
  | { readonly kind: "buffer"; readonly bufferId: number }
  | {
      readonly kind: "exception";
      readonly networkId: NetworkId;
      readonly conversation: NotifyConversation;
    };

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

export function notifySubject(
  target: NotifyTarget,
  buffers: readonly BufferProjection[],
  networks: readonly NetworkNotify[],
): NotifySubject | undefined {
  const buffer =
    target.kind === "buffer"
      ? buffers.find(({ id }) => id === target.bufferId)
      : buffers.find(
          (candidate) =>
            candidate.network_id === target.networkId &&
            namesConversation(candidate, target.conversation),
        );
  if (buffer !== undefined) return openSubject(buffer, networks);
  return target.kind === "exception"
    ? closedSubject(target, networks)
    : undefined;
}

export function pickChange(
  { conversation }: NotifySubject,
  pick: NotifyPick,
): NotifyChange {
  return pick.kind === "level"
    ? { kind: "conversation_level", conversation, level: pick.level }
    : { kind: "mute", conversation, muted: pick.muted };
}

function openSubject(
  buffer: BufferProjection,
  networks: readonly NetworkNotify[],
): NotifySubject | undefined {
  const network = networks.find(
    ({ networkId }) => networkId === buffer.network_id,
  );
  if (
    network === undefined ||
    buffer.notify === undefined ||
    buffer.kind === "server"
  )
    return undefined;
  return {
    networkId: network.networkId,
    kind: buffer.kind,
    title: buffer.title,
    level: buffer.notify.set,
    muted: buffer.notify.muted,
    networkLevel: networkLevel(network.rules),
    source: network.rules.source,
    conversation: buffer.notify.conversation,
  };
}

function closedSubject(
  target: Extract<NotifyTarget, { kind: "exception" }>,
  networks: readonly NetworkNotify[],
): NotifySubject | undefined {
  const network = networks.find(
    ({ networkId }) => networkId === target.networkId,
  );
  if (network === undefined) return undefined;
  const exception = network.rules.exceptions.find((candidate) =>
    sameConversation(candidate.conversation, target.conversation),
  );
  return {
    networkId: network.networkId,
    kind: target.conversation.kind,
    title: conversationName(target.conversation),
    level: exception?.level ?? null,
    muted: exception?.muted ?? false,
    networkLevel: networkLevel(network.rules),
    source: network.rules.source,
    conversation: target.conversation,
  };
}

function sameConversation(a: NotifyConversation, b: NotifyConversation) {
  return conversationName(a) === conversationName(b) && a.kind === b.kind;
}

function conversationName(conversation: NotifyConversation): string {
  return conversation.kind === "channel"
    ? conversation.name
    : conversation.nick;
}

/**
 * The engine names exceptions casefolded and buffers by display name, so an open buffer is
 * matched by folding its title under ascii and rfc1459 alike.
 */
function namesConversation(
  buffer: BufferProjection,
  conversation: NotifyConversation,
): boolean {
  if (buffer.kind !== conversation.kind) return false;
  const name = conversationName(conversation);
  const lower = buffer.title.toLowerCase();
  return lower === name || rfc1459Fold(lower) === name;
}

function rfc1459Fold(lower: string): string {
  return lower.replace(
    /[[\]\\~]/gu,
    (character) => rfc1459Pairs[character] ?? character,
  );
}

const rfc1459Pairs: Readonly<Record<string, string>> = {
  "[": "{",
  "]": "}",
  "\\": "|",
  "~": "^",
};

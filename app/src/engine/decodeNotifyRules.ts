import { NOTIFY_LEVELS } from "../notify/notify-levels";
import { decodeArray, isOneOf, isRecord } from "./decode-primitives";
import type { ConversationNotify } from "./generated/ConversationNotify";
import { ENGINE_MESSAGE_KEYS } from "./generated/EngineMessageKeys";
import type { NotifyConversation } from "./generated/NotifyConversation";
import type { NotifyException } from "./generated/NotifyException";
import type { NotifyLevel } from "./generated/NotifyLevel";
import type { NotifyOutcome } from "./generated/NotifyOutcome";
import type { NotifyRules } from "./generated/NotifyRules";
import type { NotifySaveState } from "./generated/NotifySaveState";

export const NOTIFY_OUTCOMES: readonly NotifyOutcome[] = [
  "chatter",
  "mention",
  "direct",
];

function isNullableLevel(value: unknown): value is NotifyLevel | null {
  return value === null || isOneOf(value, NOTIFY_LEVELS);
}

export function decodeConversationNotify(
  value: unknown,
): ConversationNotify | undefined {
  const conversation = isRecord(value)
    ? decodeConversation(value.conversation)
    : undefined;
  if (
    !isRecord(value) ||
    conversation === undefined ||
    !isOneOf(value.effective, NOTIFY_LEVELS) ||
    !isNullableLevel(value.set) ||
    !isOneOf(value.network, NOTIFY_LEVELS) ||
    typeof value.muted !== "boolean"
  ) {
    return undefined;
  }
  return {
    conversation,
    effective: value.effective,
    set: value.set,
    network: value.network,
    muted: value.muted,
  };
}

export function decodeNotifyRules(value: unknown): NotifyRules | undefined {
  const save = isRecord(value) ? decodeSaveState(value.save) : undefined;
  const exceptions = isRecord(value)
    ? decodeArray(value.exceptions, decodeException)
    : undefined;
  if (
    !isRecord(value) ||
    !isOneOf(value.source, ["server", "device"]) ||
    !isOneOf(value.default, NOTIFY_LEVELS) ||
    !isNullableLevel(value.level) ||
    save === undefined ||
    exceptions === undefined
  ) {
    return undefined;
  }
  return {
    source: value.source,
    default: value.default,
    level: value.level,
    save,
    exceptions,
  };
}

function decodeSaveState(value: unknown): NotifySaveState | undefined {
  if (!isRecord(value)) return undefined;
  switch (value.state) {
    case "saved":
    case "saving":
    case "full":
    case "newer_format":
      return { state: value.state };
    case "failed":
      return isOneOf(value.message_key, ENGINE_MESSAGE_KEYS)
        ? { state: value.state, message_key: value.message_key }
        : undefined;
    default:
      return undefined;
  }
}

function decodeException(value: unknown): NotifyException | undefined {
  const conversation = isRecord(value)
    ? decodeConversation(value.conversation)
    : undefined;
  if (
    !isRecord(value) ||
    conversation === undefined ||
    !isNullableLevel(value.level) ||
    typeof value.muted !== "boolean"
  ) {
    return undefined;
  }
  return { conversation, level: value.level, muted: value.muted };
}

function decodeConversation(value: unknown): NotifyConversation | undefined {
  if (!isRecord(value)) return undefined;
  if (value.kind === "channel" && typeof value.name === "string")
    return { kind: value.kind, name: value.name };
  if (value.kind === "direct" && typeof value.nick === "string")
    return { kind: value.kind, nick: value.nick };
  return undefined;
}

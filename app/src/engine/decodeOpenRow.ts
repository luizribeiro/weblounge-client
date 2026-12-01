import { isNullableString, isOneOf, isRecord } from "./decode-primitives";
import type { OpenRow } from "./generated/OpenRow";

export function decodeOpenRow(value: unknown): OpenRow | undefined {
  if (!isRecord(value)) return undefined;
  const { type, name, topic } = value;
  switch (type) {
    case "person":
      return typeof value.nick === "string" &&
        (value.presence === null ||
          isOneOf(value.presence, ["online", "away", "offline"])) &&
        typeof value.bot === "boolean"
        ? { type, nick: value.nick, presence: value.presence, bot: value.bot }
        : undefined;
    case "channel":
      return typeof name === "string" &&
        isNullableString(topic) &&
        typeof value.users === "number"
        ? { type, name, topic, users: value.users }
        : undefined;
    case "joined":
      return typeof name === "string" &&
        isNullableString(topic) &&
        typeof value.buffer_id === "number"
        ? { type, name, topic, buffer_id: value.buffer_id }
        : undefined;
    case "new_channel":
      return typeof name === "string" ? { type, name } : undefined;
    default:
      return undefined;
  }
}

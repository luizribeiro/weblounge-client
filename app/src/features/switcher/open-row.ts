import type { OpenRow } from "../../engine/generated/OpenRow";
import { t } from "../../strings";
import type { PrefixedConversation } from "../sidebar/BufferPrefix";
import {
  conversationTitleLabel,
  withPresenceLabel,
} from "../sidebar/conversation-label";

export type OpenRowIntent =
  | { readonly kind: "direct"; readonly nick: string }
  | { readonly kind: "join"; readonly channel: string }
  | { readonly kind: "show"; readonly bufferId: number };

export interface OpenRowView {
  readonly prefix: PrefixedConversation;
  readonly name: string;
  readonly suffix: string | undefined;
  readonly users: number | undefined;
  readonly label: string;
}

export function openRowIntent(row: OpenRow): OpenRowIntent {
  switch (row.type) {
    case "person":
      return { kind: "direct", nick: row.nick };
    case "channel":
    case "new_channel":
      return { kind: "join", channel: row.name };
    case "joined":
      return { kind: "show", bufferId: row.buffer_id };
    default: {
      const exhaustive: never = row;
      return exhaustive;
    }
  }
}

/** Names the row's conversation, so a row keeps its identity when the rows are refreshed. */
export function openRowKey(row: OpenRow): string {
  return row.type === "person"
    ? `person-${row.nick}`
    : `${row.type}-${row.name}`;
}

export function openRowView(row: OpenRow): OpenRowView {
  if (row.type === "person") {
    const prefix: PrefixedConversation = {
      kind: "direct",
      title: row.nick,
      peer_bot: row.bot,
      ...(row.presence === null ? {} : { peer_presence: row.presence }),
    };
    return {
      prefix,
      name: row.nick,
      suffix: undefined,
      users: undefined,
      label: withPresenceLabel(
        conversationTitleLabel(prefix),
        prefix.peer_presence,
      ),
    };
  }
  const topic =
    row.type === "new_channel" || row.topic === null || row.topic === ""
      ? undefined
      : row.topic;
  const users = row.type === "channel" ? row.users : undefined;
  const named = [row.name, topic].filter(Boolean).join(", ");
  return {
    prefix: { kind: "channel", title: row.name },
    name: row.name.slice(1),
    suffix: topic,
    users,
    label:
      row.type === "new_channel"
        ? t("open.new_channel", { name: row.name })
        : users === undefined
          ? named
          : t(users === 1 ? "open.users.one" : "open.users.many", {
              label: named,
              count: String(users),
            }),
  };
}

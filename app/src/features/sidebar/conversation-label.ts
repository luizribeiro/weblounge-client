import type { PeerPresence } from "../../engine/protocol";
import { t } from "../../strings";
import type { PrefixedConversation } from "./BufferPrefix";

/** The conversation's title as read aloud, naming the bot icon its prefix shows. */
export function conversationTitleLabel(
  conversation: PrefixedConversation,
): string {
  return conversation.peer_bot === true
    ? t("sidebar.row_bot_label", {
        title: conversation.title,
        bot: t("common.bot_icon"),
      })
    : conversation.title;
}

/** Ends a row's label with the presence its dot shows. */
export function withPresenceLabel(
  label: string,
  presence: PeerPresence | undefined,
): string {
  return presence === undefined
    ? label
    : t("sidebar.row_presence_label", {
        label,
        presence: t(`sidebar.presence.${presence}`),
      });
}

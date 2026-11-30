import {
  type NotificationStream,
  notificationTag,
  type StackedNotification,
  stackPresentation,
} from "../push/notification-stacking";
import type { PushNotificationOptions } from "../push/push-notification";
import { notificationDataIsRead } from "../push/push-notification-state";
import {
  bufferPath,
  type ChatNotificationMessage,
  chatNotification,
  conversationTag,
  withNotificationCount,
} from "./page-notification-format";

export interface PageNotification {
  onclick: ((event: Event) => void) | null;
  onclose: ((event: Event) => void) | null;
  close(): void;
}

export interface PageNotificationOptions {
  readonly body?: string;
  readonly tag?: string;
  readonly silent?: boolean;
  readonly renotify?: boolean;
}

export type CreatePageNotification = (
  title: string,
  options: PageNotificationOptions,
) => PageNotification;

interface PostedNotification extends StackedNotification {
  readonly notification: PageNotification;
  readonly messageId: string;
}

const rememberedMessageLimit = 512;

export class PageNotifier {
  readonly #create: CreatePageNotification;
  readonly #openRoute: (route: string) => void;
  readonly #postedMessageIds = new Set<string>();
  readonly #byTag = new Map<string, PostedNotification>();

  constructor(
    create: CreatePageNotification,
    openRoute: (route: string) => void,
  ) {
    this.#create = create;
    this.#openRoute = openRoute;
  }

  /** Shows one message in its conversation's notification for `stream`, replacing the last. */
  post(
    message: ChatNotificationMessage,
    stream: NotificationStream,
    unreadCount: number,
  ): boolean {
    if (this.#postedMessageIds.has(message.msgid)) return false;
    this.#rememberMessage(message.msgid);
    const conversation = conversationTag(message.networkLabel, message.buffer);
    const tag = notificationTag(conversation, stream);
    const { title, options } = stackPresentation(
      withNotificationCount(chatNotification(message, stream), unreadCount),
      [...this.#byTag.values()],
    );
    this.#close(tag);
    const notification = this.#show(title, pageOptions(options));
    if (notification === undefined) return false;
    const route = bufferPath(
      message.networkLabel,
      message.buffer,
      message.direct,
    );
    notification.onclick = () => {
      this.#close(tag);
      this.#openRoute(route);
    };
    notification.onclose = () => this.#forgetDismissed(tag, notification);
    this.#byTag.set(tag, {
      notification,
      conversationTag: conversation,
      stream,
      messageId: message.msgid,
      messageTime: message.time,
    });
    return true;
  }

  /** Closes both of a conversation's notifications once its read marker covers them. */
  closeRead(readMarkers: ReadonlyMap<string, number>): void {
    for (const [tag, posted] of this.#byTag) {
      if (notificationDataIsRead(posted, readMarkers)) this.#close(tag);
    }
  }

  /** Withdraws a notification whose message was deleted. */
  closeMessages(msgids: readonly string[]): void {
    for (const [tag, posted] of this.#byTag)
      if (msgids.includes(posted.messageId)) this.#close(tag);
  }

  #show(
    title: string,
    options: PageNotificationOptions,
  ): PageNotification | undefined {
    try {
      return this.#create(title, options);
    } catch {
      // Chrome for Android only shows notifications through a service worker
      // and throws from the constructor: https://crbug.com/481856
      return undefined;
    }
  }

  #close(tag: string): void {
    this.#byTag.get(tag)?.notification.close();
    this.#byTag.delete(tag);
  }

  /** A notification the person or browser closed no longer holds back its conversation's chatter. */
  #forgetDismissed(tag: string, notification: PageNotification): void {
    if (this.#byTag.get(tag)?.notification === notification)
      this.#byTag.delete(tag);
  }

  #rememberMessage(msgid: string): void {
    this.#postedMessageIds.add(msgid);
    if (this.#postedMessageIds.size <= rememberedMessageLimit) return;
    const oldest = this.#postedMessageIds.values().next().value;
    if (oldest !== undefined) this.#postedMessageIds.delete(oldest);
  }
}

function pageOptions({
  body,
  tag,
  silent,
  renotify,
}: PushNotificationOptions): PageNotificationOptions {
  return {
    ...(body === undefined ? {} : { body }),
    ...(tag === undefined ? {} : { tag }),
    ...(typeof silent === "boolean" ? { silent } : {}),
    ...(renotify === undefined ? {} : { renotify }),
  };
}

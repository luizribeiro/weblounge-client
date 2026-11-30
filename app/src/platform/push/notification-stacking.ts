import type { NotifyOutcome } from "../../engine/generated/NotifyOutcome";
import type { NotificationPresentation } from "./push-notification";

/** notify-rules' `Stream`: which of its conversation's notifications a line lands in. */
export type NotificationStream = "chatter" | "alert";

/** notify-rules' `QUIET_SPELL`; `fixtures/notify/stacking.json` keeps the two equal. */
export const quietSpellMs = 5 * 60_000;

/** What a shown notification needs to stack: its conversation, stream and line's time. */
export interface StackedNotification {
  readonly conversationTag: string;
  readonly stream: NotificationStream;
  readonly messageTime: string;
}

export function streamOf(outcome: NotifyOutcome): NotificationStream {
  return outcome === "chatter" ? "chatter" : "alert";
}

/** notify-rules' `sounds`: chatter sounds only once its shown chatter is a quiet spell old. */
export function streamSounds(
  stream: NotificationStream,
  lineMs: number,
  shownChatterMs: number | undefined,
): boolean {
  return (
    stream === "alert" ||
    shownChatterMs === undefined ||
    lineMs - shownChatterMs >= quietSpellMs
  );
}

/** The platform tag: alerts keep the conversation's tag, chatter takes its own beside it. */
export function notificationTag(
  conversationTag: string,
  stream: NotificationStream,
): string {
  return stream === "chatter" ? `${conversationTag} chatter` : conversationTag;
}

/**
 * Whether a notification alerts. A same-tag replacement alerts only with `renotify`, and
 * `renotify` with `silent` throws (https://notifications.spec.whatwg.org/#show-steps). Firefox
 * lacks `renotify`, and Safari lacks it and tag replacement too (https://webkit.org/b/258922),
 * so `silent` is what quiets a replacement there.
 */
export function alertingOptions(sounds: boolean): {
  readonly silent: boolean;
  readonly renotify?: true;
} {
  return sounds ? { silent: false, renotify: true } : { silent: true };
}

/** The stream a notification's data names; notifications from before stacking are alerts. */
export function dataStream(data: unknown): NotificationStream {
  return typeof data === "object" &&
    data !== null &&
    "stream" in data &&
    data.stream === "chatter"
    ? "chatter"
    : "alert";
}

/** The server time of the newest chatter line still shown for a conversation. */
export function shownChatterMs(
  shown: readonly StackedNotification[],
  conversationTag: string,
): number | undefined {
  const times = shown
    .filter(
      (notification) =>
        notification.stream === "chatter" &&
        notification.conversationTag === conversationTag,
    )
    .map((notification) => Date.parse(notification.messageTime))
    .filter((time) => !Number.isNaN(time));
  return times.length === 0 ? undefined : Math.max(...times);
}

/**
 * Moves a notification into its conversation's stream: chatter takes its own tag and sounds only
 * a quiet spell after the chatter `shown` still holds, and alerts always sound.
 */
export function stackPresentation(
  presentation: NotificationPresentation,
  shown: readonly StackedNotification[],
): NotificationPresentation {
  const { data, tag } = presentation.options;
  const stacked = stackedNotification(data);
  const conversation = stacked?.conversationTag ?? tag;
  if (conversation === undefined) return presentation;
  const stream = dataStream(data);
  const sounds =
    stacked === undefined ||
    streamSounds(
      stream,
      Date.parse(stacked.messageTime),
      shownChatterMs(shown, conversation),
    );
  return {
    ...presentation,
    options: {
      ...presentation.options,
      tag: notificationTag(conversation, stream),
      ...alertingOptions(sounds),
    },
  };
}

/** A shown notification's stacking fields, when its data carries them. */
export function stackedNotification(
  data: unknown,
): StackedNotification | undefined {
  if (
    typeof data !== "object" ||
    data === null ||
    !("conversationTag" in data) ||
    typeof data.conversationTag !== "string" ||
    !("messageTime" in data) ||
    typeof data.messageTime !== "string"
  ) {
    return undefined;
  }
  return {
    conversationTag: data.conversationTag,
    stream: dataStream(data),
    messageTime: data.messageTime,
  };
}

import { describe, expect, it } from "vitest";
import type { ChatNotificationMessage } from "./page-notification-format";
import {
  type PageNotification,
  type PageNotificationOptions,
  PageNotifier,
} from "./page-notifier";

class RecordedNotification implements PageNotification {
  onclick: ((event: Event) => void) | null = null;
  onclose: ((event: Event) => void) | null = null;
  closed = false;

  constructor(
    readonly title: string,
    readonly options: PageNotificationOptions,
  ) {}

  close(): void {
    this.closed = true;
  }
}

function harness() {
  const shown: RecordedNotification[] = [];
  const opened: string[] = [];
  const notifier = new PageNotifier(
    (title, options) => {
      const notification = new RecordedNotification(title, options);
      shown.push(notification);
      return notification;
    },
    (route) => opened.push(route),
  );
  return { notifier, shown, opened };
}

const directMessage: ChatNotificationMessage = {
  networkLabel: "weblounge",
  buffer: "mel",
  direct: true,
  sender: "mel",
  action: false,
  text: "are you around?",
  msgid: "msg-101",
  time: "2026-11-12T15:00:00.000Z",
};

const channelMention: ChatNotificationMessage = {
  networkLabel: "weblounge",
  buffer: "#lounge",
  direct: false,
  sender: "ana",
  action: false,
  text: "luiz: can you review the deploy?",
  msgid: "msg-102",
  time: "2026-11-12T15:01:00.000Z",
};

describe("PageNotifier", () => {
  it("shows a direct message with the push path's title, body and tag", () => {
    const { notifier, shown } = harness();

    expect(notifier.post(directMessage, "alert", 1)).toBe(true);

    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toBe("mel");
    expect(shown[0]?.options).toEqual({
      body: "are you around?",
      tag: "weblounge/mel",
      silent: false,
      renotify: true,
    });
  });

  it("posts each msgid once, even when the engine repeats it", () => {
    const { notifier, shown } = harness();

    notifier.post(channelMention, "alert", 1);
    expect(notifier.post(channelMention, "alert", 1)).toBe(false);

    expect(shown).toHaveLength(1);
  });

  it("keeps one notification per conversation with the unread count", () => {
    const { notifier, shown } = harness();

    notifier.post(channelMention, "alert", 1);
    notifier.post(
      {
        ...channelMention,
        msgid: "msg-103",
        text: "luiz: ping",
        time: "2026-11-12T15:02:00.000Z",
      },
      "alert",
      2,
    );
    notifier.post(directMessage, "alert", 1);

    expect(shown.map((notification) => notification.closed)).toEqual([
      true,
      false,
      false,
    ]);
    expect(shown[1]?.options.body).toBe("luiz: ping\n· 2 new messages");
  });

  it("opens the conversation and closes the notification on click", () => {
    const { notifier, shown, opened } = harness();
    notifier.post(channelMention, "alert", 1);

    shown[0]?.onclick?.(new Event("click"));

    expect(opened).toEqual(["/weblounge/lounge"]);
    expect(shown[0]?.closed).toBe(true);
  });

  it("closes only notifications covered by their conversation's read marker", () => {
    const { notifier, shown } = harness();
    notifier.post(directMessage, "alert", 1);
    notifier.post(channelMention, "alert", 1);

    notifier.closeRead(
      new Map([
        ["weblounge/mel", Date.parse("2026-11-12T15:00:00.000Z")],
        ["weblounge/#lounge", Date.parse("2026-11-12T15:00:30.000Z")],
      ]),
    );

    expect(shown.map((notification) => notification.closed)).toEqual([
      true,
      false,
    ]);
  });

  it("withdraws only the notification showing a deleted message", () => {
    const { notifier, shown } = harness();
    notifier.post(directMessage, "alert", 1);
    notifier.post(channelMention, "alert", 1);

    notifier.closeMessages(["msg-102", "msg-unknown"]);

    expect(shown.map((notification) => notification.closed)).toEqual([
      false,
      true,
    ]);
  });

  it("skips posting when the platform refuses to construct notifications", () => {
    const notifier = new PageNotifier(
      () => {
        throw new TypeError("Illegal constructor");
      },
      () => undefined,
    );

    expect(notifier.post(directMessage, "alert", 1)).toBe(false);
  });
});

describe("PageNotifier stacking", () => {
  const chatterAt = (
    minute: number,
    text: string,
  ): ChatNotificationMessage => ({
    ...channelMention,
    text,
    msgid: `chatter-${minute}-${text}`,
    time: new Date(
      Date.parse("2026-11-12T15:00:00.000Z") + minute * 60_000,
    ).toISOString(),
  });

  it("replaces one chatter notification, alerting only on the first line", () => {
    const { notifier, shown } = harness();

    notifier.post(chatterAt(0, "lunch anyone?"), "chatter", 1);
    notifier.post(chatterAt(1, "pizza?"), "chatter", 2);
    notifier.post(chatterAt(4, "tacos it is"), "chatter", 3);

    expect(
      shown.map(({ closed, options }) => ({ closed, ...options })),
    ).toEqual([
      {
        closed: true,
        body: "lunch anyone?",
        tag: "weblounge/#lounge chatter",
        silent: false,
        renotify: true,
      },
      {
        closed: true,
        body: "pizza?\n· 2 new messages",
        tag: "weblounge/#lounge chatter",
        silent: true,
      },
      {
        closed: false,
        body: "tacos it is\n· 3 new messages",
        tag: "weblounge/#lounge chatter",
        silent: true,
      },
    ]);
  });

  it("alerts a mention apart from the channel's chatter", () => {
    const { notifier, shown } = harness();

    notifier.post(chatterAt(0, "lunch anyone?"), "chatter", 1);
    notifier.post(chatterAt(1, "luiz: you in?"), "alert", 2);
    notifier.post(chatterAt(2, "pizza?"), "chatter", 3);

    expect(
      shown.map(({ closed, options }) => [options.tag, options.silent, closed]),
    ).toEqual([
      ["weblounge/#lounge chatter", false, true],
      ["weblounge/#lounge", false, false],
      ["weblounge/#lounge chatter", true, false],
    ]);
  });

  it("alerts chatter again after a quiet spell", () => {
    const { notifier, shown } = harness();

    notifier.post(chatterAt(0, "morning"), "chatter", 1);
    notifier.post(chatterAt(4, "coffee?"), "chatter", 2);
    notifier.post(chatterAt(9, "standup in 5"), "chatter", 3);

    expect(shown.map(({ options }) => options.silent)).toEqual([
      false,
      true,
      false,
    ]);
  });

  it("alerts the next chatter line once the person dismissed the last", () => {
    const { notifier, shown } = harness();

    notifier.post(chatterAt(0, "morning"), "chatter", 1);
    shown[0]?.onclose?.(new Event("close"));
    notifier.post(chatterAt(1, "coffee?"), "chatter", 2);

    expect(shown.map(({ options }) => options.silent)).toEqual([false, false]);
  });

  it("closes both of a conversation's notifications on read", () => {
    const { notifier, shown } = harness();
    notifier.post(chatterAt(0, "lunch anyone?"), "chatter", 1);
    notifier.post(chatterAt(1, "luiz: you in?"), "alert", 2);

    notifier.closeRead(
      new Map([["weblounge/#lounge", Date.parse("2026-11-12T15:01:00.000Z")]]),
    );
    notifier.post(chatterAt(2, "pizza?"), "chatter", 1);

    expect(
      shown.map(({ closed, options }) => [options.silent, closed]),
    ).toEqual([
      [false, true],
      [false, true],
      [false, false],
    ]);
  });
});

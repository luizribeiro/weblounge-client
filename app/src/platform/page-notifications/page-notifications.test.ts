import { describe, expect, it, vi } from "vitest";
import type {
  BufferProjection,
  MessageProjection,
} from "../../engine/protocol";
import type { PushDelivery } from "./page-notification-policy";
import {
  chatNotificationMessage,
  type PageNotificationContext,
  PageNotifications,
} from "./page-notifications";
import type {
  PageNotification,
  PageNotificationOptions,
} from "./page-notifier";
import type { PostingTabLocks } from "./posting-tab-lock";

const directBuffer: BufferProjection = {
  id: 7,
  network_id: 1,
  kind: "direct",
  sync_state: "synced",
  title: "mel",
  draft_key: "9:weblounge:rfc1459:mel",
  topic: null,
  unread: 1,
  mentions: 1,
  notifying: 1,
};

const peerMessage: MessageProjection = {
  id: 41,
  author: "mel",
  text: "are you around?",
  kind: "text",
  bot: false,
  authorship: "other",
  nick_color_index: 2,
  highlighted: false,
  delivery: "received",
  local_send_id: null,
  server_ids: ["msg-41"],
  server_time_ms: Date.parse("2026-11-12T15:00:00.000Z"),
  received_at_ms: Date.parse("2026-11-12T15:00:00.020Z"),
};

const directMessage = {
  buffer: directBuffer,
  message: peerMessage,
  outcome: "direct",
} as const;

interface Shown {
  readonly title: string;
  readonly options: PageNotificationOptions;
}

function harness(
  overrides: Partial<{
    pushDelivery: PushDelivery;
    switchedOn: boolean;
    foreground: boolean;
    shown: ReadonlySet<number>;
    supported: boolean;
    locks: PostingTabLocks;
  }> = {},
) {
  const shown: Shown[] = [];
  const opened: string[] = [];
  const context: PageNotificationContext = {
    networkLabel: (networkId) => (networkId === 1 ? "weblounge" : undefined),
    pushDelivery: () => overrides.pushDelivery ?? "unavailable",
    switchedOn: () => overrides.switchedOn ?? true,
    pageForeground: () => overrides.foreground ?? false,
    shownBufferIds: () => overrides.shown ?? new Set([7]),
    openRoute: (route) => opened.push(route),
  };
  const notifications = new PageNotifications(context, {
    locks: overrides.locks,
    notifications:
      overrides.supported === false
        ? undefined
        : {
            permission: () => "granted",
            create: (title, options): PageNotification => {
              shown.push({ title, options });
              return { onclick: null, onclose: null, close: () => undefined };
            },
          },
  });
  return { notifications, shown, opened };
}

describe("PageNotifications", () => {
  it("posts a direct message while the page is in the background", () => {
    const { notifications, shown } = harness();

    notifications.handle(directMessage);

    expect(shown).toEqual([
      {
        title: "mel",
        options: {
          body: "are you around?",
          tag: "weblounge/mel",
          silent: false,
          renotify: true,
        },
      },
    ]);
  });

  it("posts channel chatter in its own stack, counting what notifies", () => {
    const { notifications, shown } = harness();

    notifications.handle({
      buffer: {
        ...directBuffer,
        id: 8,
        kind: "channel",
        title: "#lounge",
        unread: 3,
        mentions: 0,
        notifying: 3,
      },
      message: { ...peerMessage, text: "lunch anyone?" },
      outcome: "chatter",
    });

    expect(shown).toEqual([
      {
        title: "mel in #lounge",
        options: {
          body: "lunch anyone?\n· 3 new messages",
          tag: "weblounge/#lounge chatter",
          silent: false,
          renotify: true,
        },
      },
    ]);
  });

  it("stays quiet for the buffer on screen in the foreground", () => {
    const { notifications, shown } = harness({ foreground: true });

    notifications.handle(directMessage);

    expect(shown).toEqual([]);
  });

  it("leaves the alert to Web Push when this device receives push", () => {
    const { notifications, shown } = harness({ pushDelivery: "active" });

    notifications.handle(directMessage);

    expect(shown).toEqual([]);
  });

  it("stays quiet while the person has switched page notifications off", () => {
    const { notifications, shown } = harness({ switchedOn: false });

    notifications.handle(directMessage);

    expect(shown).toEqual([]);
  });

  it("does nothing where the Notification API is missing", () => {
    const { notifications, shown } = harness({ supported: false });

    notifications.handle(directMessage);

    expect(shown).toEqual([]);
  });

  it("still posts when the platform refuses the posting-tab lock", async () => {
    const { notifications, shown } = harness({
      locks: {
        request: () =>
          Promise.reject(new DOMException("blocked", "SecurityError")),
      },
    });

    await vi.waitFor(() => {
      notifications.handle(directMessage);
      expect(shown).toHaveLength(1);
    });
  });

  it("ignores buffers of networks the page no longer knows", () => {
    const { notifications, shown } = harness();

    notifications.handle({
      ...directMessage,
      buffer: { ...directBuffer, network_id: 9 },
    });

    expect(shown).toEqual([]);
  });
});

describe("chatNotificationMessage", () => {
  it("maps a channel action to the push formatter's input", () => {
    expect(
      chatNotificationMessage(
        "weblounge",
        { ...directBuffer, kind: "channel", title: "#lounge" },
        {
          ...peerMessage,
          kind: "action",
          text: "waves at luiz",
          server_ids: [],
          server_time_ms: null,
        },
      ),
    ).toEqual({
      networkLabel: "weblounge",
      buffer: "#lounge",
      direct: false,
      sender: "mel",
      action: true,
      text: "waves at luiz",
      msgid: "local:41",
      time: "2026-11-12T15:00:00.020Z",
    });
  });
});

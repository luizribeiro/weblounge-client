import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  alertingOptions,
  dataStream,
  type NotificationStream,
  notificationTag,
  quietSpellMs,
  shownChatterMs,
  stackedNotification,
  stackPresentation,
  streamOf,
  streamSounds,
} from "./notification-stacking";

interface StackingCase {
  readonly name: string;
  readonly stream: NotificationStream;
  readonly line_ms: number;
  readonly shown_chatter_ms: number | null;
  readonly sounds: boolean;
}

const fixture = JSON.parse(
  readFileSync("../fixtures/notify/stacking.json", "utf8"),
) as {
  readonly version: number;
  readonly quiet_spell_ms: number;
  readonly cases: readonly StackingCase[];
};

describe("notification stacking", () => {
  it("keeps notify-rules' quiet spell", () => {
    expect(fixture.version).toBe(1);
    expect(quietSpellMs).toBe(fixture.quiet_spell_ms);
  });

  it.each(fixture.cases)("matches the Rust decision: $name", (stackingCase) => {
    expect(
      streamSounds(
        stackingCase.stream,
        stackingCase.line_ms,
        stackingCase.shown_chatter_ms ?? undefined,
      ),
    ).toBe(stackingCase.sounds);
  });

  it("stacks chatter, while mentions and direct messages alert", () => {
    expect(streamOf("chatter")).toBe("chatter");
    expect(streamOf("mention")).toBe("alert");
    expect(streamOf("direct")).toBe("alert");
  });

  it("gives chatter its own tag beside the conversation's alerts", () => {
    expect(notificationTag("Lounge/#lounge", "alert")).toBe("Lounge/#lounge");
    expect(notificationTag("Lounge/#lounge", "chatter")).toBe(
      "Lounge/#lounge chatter",
    );
  });

  it("renotifies an alert and silences a quiet replacement, never both", () => {
    expect(alertingOptions(true)).toEqual({ silent: false, renotify: true });
    expect(alertingOptions(false)).toEqual({ silent: true });
  });

  it("reads notifications from before stacking as alerts", () => {
    expect(dataStream({ stream: "chatter" })).toBe("chatter");
    expect(dataStream({ stream: "alert" })).toBe("alert");
    expect(dataStream({ conversationTag: "Lounge/iris" })).toBe("alert");
    expect(dataStream(undefined)).toBe("alert");
  });

  it("finds the newest chatter line a conversation still shows", () => {
    const shown = [
      {
        conversationTag: "Lounge/#lounge",
        stream: "chatter",
        messageTime: "2026-11-30T12:00:00.000Z",
      },
      {
        conversationTag: "Lounge/#lounge",
        stream: "chatter",
        messageTime: "2026-11-30T12:02:00.000Z",
      },
      {
        conversationTag: "Lounge/#lounge",
        stream: "alert",
        messageTime: "2026-11-30T12:04:00.000Z",
      },
      {
        conversationTag: "Lounge/#ops",
        stream: "chatter",
        messageTime: "2026-11-30T12:05:00.000Z",
      },
    ] as const;

    expect(shownChatterMs(shown, "Lounge/#lounge")).toBe(
      Date.parse("2026-11-30T12:02:00.000Z"),
    );
    expect(shownChatterMs(shown, "Lounge/#random")).toBeUndefined();
  });

  it("moves a pushed line into its stream, sounding by what is shown", () => {
    const line = (stream: NotificationStream, messageTime: string) => ({
      title: "mel in #lounge",
      options: {
        body: "pizza?",
        tag: "Lounge/#lounge",
        data: {
          route: "/Lounge/lounge",
          conversationTag: "Lounge/#lounge",
          messageId: "m",
          messageTime,
          stream,
        },
      },
    });
    const shown = [
      {
        conversationTag: "Lounge/#lounge",
        stream: "chatter",
        messageTime: "2026-11-30T12:00:00.000Z",
      },
    ] as const;

    expect(
      stackPresentation(line("chatter", "2026-11-30T12:01:00.000Z"), shown)
        .options,
    ).toMatchObject({ tag: "Lounge/#lounge chatter", silent: true });
    expect(
      stackPresentation(line("chatter", "2026-11-30T12:05:00.000Z"), shown)
        .options,
    ).toMatchObject({
      tag: "Lounge/#lounge chatter",
      silent: false,
      renotify: true,
    });
    expect(
      stackPresentation(line("alert", "2026-11-30T12:01:00.000Z"), shown)
        .options,
    ).toMatchObject({ tag: "Lounge/#lounge", silent: false, renotify: true });
  });

  it("lets an invite, which names no line, alert on its channel's tag", () => {
    const invite = {
      title: "mel",
      options: {
        body: "Invited you to #secret",
        tag: "Lounge/#secret",
        data: { route: "/Lounge/secret", stream: "alert" },
      },
    };

    expect(stackPresentation(invite, []).options).toEqual({
      ...invite.options,
      silent: false,
      renotify: true,
    });
  });

  it("reads stacking fields only from chat notification data", () => {
    expect(
      stackedNotification({
        route: "/Lounge/lounge",
        conversationTag: "Lounge/#lounge",
        messageTime: "2026-11-30T12:00:00.000Z",
        stream: "chatter",
      }),
    ).toEqual({
      conversationTag: "Lounge/#lounge",
      stream: "chatter",
      messageTime: "2026-11-30T12:00:00.000Z",
    });
    expect(stackedNotification({ route: "/" })).toBeUndefined();
  });
});

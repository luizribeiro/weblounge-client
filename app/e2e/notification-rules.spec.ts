import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { submit } from "./channel-commands";
import type { IrcClient } from "./irc-client";
import { expect, type IrcTestAccount, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import {
  installPageNotificationStub,
  type PostedPageNotification,
  pageNotificationAlerts,
  postedPageNotifications,
} from "./page-notification-stub";
import { backToChatList, expectSettled } from "./settled";
import { escapeRegex } from "./sidebar-rows";

const screenshots = path.join(
  process.cwd(),
  "e2e",
  "screenshots",
  "notification-rules",
);

test.describe("notification rules from commands against local Ergo", () => {
  test.beforeEach(async ({ page }) => {
    await installNativeFeelInstrumentation(page);
    await installPageNotificationStub(page, {
      permission: "granted",
      requestResult: "granted",
    });
    await installAppBadgeSpy(page);
  });

  test("/notify every makes a channel's chatter notify and badge the app, not the tab title", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("every");
    const peer = await irc.peer("every", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);

    await peer.privmsgConfirmed(lounge, "before every message");
    await expect(row(page, lounge)).toHaveAttribute("data-unread", "1");
    await expectTab(page, "unread", "weblounge");
    expect(await notificationsFrom(page, peer)).toEqual([]);
    expect(await currentAppBadge(page)).toBe(0);

    await commandIn(page, lounge, "/notify every");
    await openConversation(page, irc.channel);
    await expect(row(page, lounge)).toHaveAttribute("data-unread", "0");
    await peer.privmsgConfirmed(lounge, "lunch anyone?");

    await expect
      .poll(() => notificationsFrom(page, peer))
      .toEqual([
        {
          title: `${peer.nickname} in ${lounge}`,
          body: "lunch anyone?",
          tag: expect.stringMatching(new RegExp(`/${lounge} chatter$`, "u")),
          closed: false,
        },
      ]);
    await expect.poll(() => currentAppBadge(page)).toBe(1);
    await expectTab(page, "unread", "weblounge");
    await capture(page, "desktop-every");
    await nativeFeelAudit(page);
  });

  test("stacks a channel's chatter into one quiet notification, while a mention alerts apart", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("stack");
    const peer = await irc.peer("stack", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);
    await commandIn(page, lounge, "/notify every");
    await openConversation(page, irc.channel);
    const chatterTag = expect.stringMatching(
      new RegExp(`/${escapeRegex(lounge)} chatter$`, "u"),
    );
    const mentionTag = expect.stringMatching(
      new RegExp(`/${escapeRegex(lounge)}$`, "u"),
    );

    for (const line of ["lunch anyone?", "pizza?", "tacos it is"]) {
      await peer.privmsgConfirmed(lounge, line);
    }

    await expect
      .poll(() => notificationsFrom(page, peer))
      .toEqual([
        stackedChatter(peer, lounge, "lunch anyone?", true),
        stackedChatter(peer, lounge, "pizza?\n· 2 new messages", true),
        stackedChatter(peer, lounge, "tacos it is\n· 3 new messages", false),
      ]);
    expect(await pageNotificationAlerts(page)).toEqual([
      { tag: chatterTag, silent: false, renotify: true },
      { tag: chatterTag, silent: true, renotify: false },
      { tag: chatterTag, silent: true, renotify: false },
    ]);

    await peer.privmsgConfirmed(lounge, `${irc.account}: you in?`);
    await expect.poll(() => notificationsFrom(page, peer)).toHaveLength(4);
    expect((await notificationsFrom(page, peer)).slice(2)).toEqual([
      stackedChatter(peer, lounge, "tacos it is\n· 3 new messages", false),
      {
        title: `${peer.nickname} in ${lounge}`,
        body: `${irc.account}: you in?\n· 4 new messages`,
        tag: mentionTag,
        closed: false,
      },
    ]);
    expect((await pageNotificationAlerts(page))[3]).toEqual({
      tag: mentionTag,
      silent: false,
      renotify: true,
    });

    await openConversation(page, lounge);
    await expect
      .poll(async () =>
        (await notificationsFrom(page, peer)).map(({ closed }) => closed),
      )
      .toEqual([true, true, true, true]);
    await nativeFeelAudit(page);
  });

  test("/mute keeps a channel's chatter out of the tab and badge, while a mention still notifies", async ({
    page,
    irc,
  }) => {
    const muted = irc.channelNamed("muted");
    const peer = await irc.peer("muted", [irc.channel, muted]);
    await openChannels(page, irc, [muted]);

    await commandIn(page, muted, "/mute");
    await openConversation(page, irc.channel);
    await peer.privmsgConfirmed(muted, "chatter nobody needs");

    await expectBadge(row(page, muted), "quiet", "1 unread, muted");
    await expectTab(page, "connected", "weblounge");
    expect(await notificationsFrom(page, peer)).toEqual([]);
    expect(await currentAppBadge(page)).toBe(0);

    await peer.privmsgConfirmed(muted, `${irc.account}: still there?`);
    await expect
      .poll(() => notificationsFrom(page, peer))
      .toEqual([
        expect.objectContaining({
          title: `${peer.nickname} in ${muted}`,
          body: `${irc.account}: still there?`,
        }),
      ]);
    await expect.poll(() => currentAppBadge(page)).toBe(1);
    await expectBadge(
      row(page, muted),
      "mention",
      "2 unread, including mentions",
    );
    await expectTab(page, "connected", "weblounge");
    await capture(page, "desktop-muted");
    await nativeFeelAudit(page);
  });

  test("/unmute and /notify default bring a channel back to the defaults", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("restore");
    const peer = await irc.peer("restore", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);
    await commandIn(page, lounge, "/notify every");
    await commandIn(page, lounge, "/mute");

    await commandIn(page, lounge, "/unmute");
    await commandIn(page, lounge, "/notify default");
    await openConversation(page, irc.channel);
    await peer.privmsgConfirmed(lounge, "back to normal");

    await expectBadge(row(page, lounge), "unread", "1 unread");
    await expectTab(page, "unread", "weblounge");
    expect(await notificationsFrom(page, peer)).toEqual([]);
    expect(await currentAppBadge(page)).toBe(0);

    await peer.privmsgConfirmed(lounge, `${irc.account}: welcome back`);
    await expect.poll(() => notificationsFrom(page, peer)).toHaveLength(1);
    await expect.poll(() => currentAppBadge(page)).toBe(1);
    await expectTab(page, "mention", "(1) weblounge");
    await nativeFeelAudit(page);
  });

  test("a direct message only has mute", async ({ page, irc }) => {
    const peer = await irc.peer("dm-only");
    await openChannels(page, irc, []);
    await peer.privmsgConfirmed(irc.account, "hi there");
    await openConversation(page, peer.nickname);

    await submit(composer(page, peer.nickname), "/notify every");

    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Direct messages only have Mute." }),
    ).toBeVisible();
    await nativeFeelAudit(page);
  });
});

test.describe("notification rules on the phone against local Ergo", () => {
  test.use({
    colorScheme: "light",
    hasTouch: true,
    isMobile: true,
    viewport: { width: 402, height: 874 },
  });

  test.beforeEach(async ({ page }) => {
    await installNativeFeelInstrumentation(page);
    await installPageNotificationStub(page, {
      permission: "granted",
      requestResult: "granted",
    });
    await installAppBadgeSpy(page);
  });

  test("/mute quiets a channel's row while a mention still notifies, and /unmute restores it", async ({
    page,
    irc,
  }) => {
    const muted = irc.channelNamed("phone");
    const peer = await irc.peer("phone", [irc.channel, muted]);
    await page.goto(irc.url({ autojoin: [muted] }));
    await expect(row(page, muted)).toBeVisible();

    await row(page, muted).click();
    await submit(composer(page, muted), "/mute");
    await backToChatList(page, muted);
    await peer.privmsgConfirmed(muted, "phone chatter");

    await expectBadge(row(page, muted), "quiet", "1 unread, muted");
    expect(await currentAppBadge(page)).toBe(0);
    await capture(page, "phone-muted");

    await peer.privmsgConfirmed(muted, `${irc.account}: on your phone?`);
    await expect.poll(() => notificationsFrom(page, peer)).toHaveLength(1);
    await expect.poll(() => currentAppBadge(page)).toBe(1);
    await expectBadge(
      row(page, muted),
      "mention",
      "2 unread, including mentions",
    );

    await row(page, muted).click();
    await submit(composer(page, muted), "/unmute");
    await backToChatList(page, muted);
    await peer.privmsgConfirmed(muted, "chatter counts again");
    await expectBadge(row(page, muted), "unread", "1 unread");
    await nativeFeelAudit(page);
  });
});

async function openChannels(
  page: Page,
  irc: IrcTestAccount,
  channels: readonly string[],
): Promise<void> {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(irc.url({ autojoin: channels }));
  for (const channel of channels)
    await expect(row(page, channel)).toBeVisible();
  await openConversation(page, irc.channel);
}

async function openConversation(page: Page, name: string): Promise<void> {
  await row(page, name).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expectSettled(page, { conversation: name });
}

/** Types `input` in `conversation`, waiting for the engine to take it. */
async function commandIn(
  page: Page,
  conversation: string,
  input: string,
): Promise<void> {
  await openConversation(page, conversation);
  const field = composer(page, conversation);
  await submit(field, input);
  await expect(field).toHaveValue("");
}

function composer(page: Page, conversation: string): Locator {
  return page.getByRole("textbox", { name: `Message ${conversation}` });
}

function row(page: Page, name: string): Locator {
  return page.getByRole("button", {
    name: new RegExp(`^${escapeRegex(name)}(?:,|$)`, "u"),
  });
}

async function expectBadge(
  conversation: Locator,
  kind: string,
  label: string,
): Promise<void> {
  const badge = conversation.locator("[data-badge-kind]");
  await expect(badge).toHaveAttribute("data-badge-kind", kind);
  await expect(badge).toHaveAccessibleName(label);
}

function notificationsFrom(
  page: Page,
  peer: IrcClient,
): Promise<PostedPageNotification[]> {
  return postedPageNotifications(page).then((posted) =>
    posted.filter((notification) =>
      notification.title.startsWith(peer.nickname),
    ),
  );
}

function stackedChatter(
  peer: IrcClient,
  channel: string,
  body: string,
  closed: boolean,
): PostedPageNotification {
  return {
    title: `${peer.nickname} in ${channel}`,
    body,
    tag: expect.stringMatching(
      new RegExp(`/${escapeRegex(channel)} chatter$`, "u"),
    ),
    closed,
  };
}

async function expectTab(
  page: Page,
  icon: string,
  title: string,
): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        icon: document
          .querySelector('link[rel="icon"]')
          ?.getAttribute("data-tab-icon"),
        title: document.title,
      })),
    )
    .toEqual({ icon, title });
}

async function installAppBadgeSpy(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let badge = 0;
    Object.defineProperties(Navigator.prototype, {
      setAppBadge: {
        configurable: true,
        value: async (count: number) => {
          badge = count;
        },
      },
      clearAppBadge: {
        configurable: true,
        value: async () => {
          badge = 0;
        },
      },
    });
    Reflect.set(globalThis, "__appBadge", () => badge);
  });
}

function currentAppBadge(page: Page): Promise<number> {
  return page.evaluate(() => Reflect.get(globalThis, "__appBadge")());
}

/** The page in light and dark, for comparing with the mockup. */
async function capture(page: Page, name: string): Promise<void> {
  await mkdir(screenshots, { recursive: true });
  await expectSettled(page);
  await page.screenshot({ path: path.join(screenshots, `${name}-light.png`) });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "lounge-night",
  );
  await page.screenshot({ path: path.join(screenshots, `${name}-dark.png`) });
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme",
    "lounge-night",
  );
}

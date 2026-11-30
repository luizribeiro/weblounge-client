import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { screenshotWithInter } from "./inter-font";
import { expect, type IrcTestAccount, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import { expectSettled } from "./settled";
import { escapeRegex } from "./sidebar-rows";
import { tokenColor } from "./token-color";

const screenshots = path.join(
  process.cwd(),
  "e2e",
  "screenshots",
  "notification-controls",
);

test.describe("desktop notification controls against local Ergo", () => {
  test.skip(
    process.env.WEBLOUNGE_E2E_ERGO !== "1",
    "requires the flake's local Ergo fixture",
  );

  test.beforeEach(async ({ page }) => {
    await installNativeFeelInstrumentation(page);
  });

  test("mutes a channel from its menu, sets Mentions only from the bell and unmutes it again", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("controls");
    const peer = await irc.peer("controls", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);

    await chooseFromRowMenu(page, lounge, `Mute ${lounge}`);
    await expect(row(page, lounge)).toHaveAttribute(
      "data-notify-mark",
      "muted",
    );
    await peer.privmsgConfirmed(lounge, "chatter nobody needs");
    await expectBadge(row(page, lounge), "quiet", "1 unread, muted");
    await expect(row(page, lounge)).toHaveAccessibleName(
      `${lounge}, 1 unread, muted`,
    );
    await expectColour(page, row(page, lounge), "--wl-color-panel-muted");
    await restAwayFromSidebar(page);
    await expectColour(
      page,
      row(page, lounge).locator("[data-badge-kind]"),
      "--wl-color-panel-muted",
    );
    await capture(page, "rows");

    await peer.privmsgConfirmed(lounge, `${irc.account}: still there?`);
    await expectBadge(
      row(page, lounge),
      "mention",
      "2 unread, including mentions",
    );

    await openConversation(page, lounge);
    const bell = page.getByRole("button", { name: "Notifications: Muted" });
    await expect(bell).toHaveAttribute("title", "Notifications: Muted");
    await bell.click();
    const bellMenu = page.getByRole("menu", {
      name: `Notifications for ${lounge}`,
    });
    await expect(
      bellMenu.getByRole("group", { name: "Notify me about" }),
    ).toBeVisible();
    await expect(checkedChoice(bellMenu)).toHaveText(["DefaultMentions & DMs"]);
    await expect(
      bellMenu.getByRole("menuitem", { name: "Unmute" }),
    ).toBeVisible();
    await capture(page, "bell");
    await bellMenu
      .getByRole("menuitemradio", { name: "Mentions only", exact: true })
      .click();
    await expect(bellMenu).toBeHidden();
    await expect(bell).toBeFocused();

    await chooseFromRowMenu(page, lounge, `Unmute ${lounge}`);
    await expect(row(page, lounge)).toHaveAttribute(
      "data-notify-mark",
      "mentions",
    );
    await expect(row(page, lounge).locator("[data-icon='at']")).toBeVisible();
    const mentionsBell = page.getByRole("button", {
      name: "Notifications: Mentions only",
    });
    await expect(mentionsBell.locator("[data-icon='at']")).toBeVisible();
    await mentionsBell.click();
    await expect(checkedChoice(bellMenu)).toHaveText(["Mentions only"]);
    await expect(
      bellMenu.getByRole("menuitem", { name: "Mute" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(mentionsBell).toBeFocused();

    await openConversation(page, irc.channel);
    await row(page, lounge).click({ button: "right" });
    const menu = rowMenu(page, lounge);
    await expect(menuEntries(menu)).toHaveText([
      `Mute ${lounge}`,
      "DefaultMentions & DMs",
      "Every message",
      "Mentions only",
      "Nothing",
      "Leave channel",
    ]);
    await expect(checkedChoice(menu)).toHaveText(["Mentions only"]);
    await capture(page, "menu");
    await menu.getByRole("menuitemradio", { name: /^Default/u }).click();
    await expect(row(page, lounge)).not.toHaveAttribute("data-notify-mark");
    await peer.privmsgConfirmed(lounge, "chatter counts again");
    await expectBadge(row(page, lounge), "unread", "1 unread");
    await nativeFeelAudit(page);
  });

  test("mutes a direct message from its menu, which offers only Mute", async ({
    page,
    irc,
  }) => {
    const peer = await irc.peer("dm-mute");
    const friend = await irc.peer("dm-friend");
    await openChannels(page, irc, []);
    await peer.privmsgConfirmed(irc.account, "hello from a bot");
    await friend.privmsgConfirmed(irc.account, "lunch?");
    await expect(row(page, peer.nickname)).toBeVisible();

    await row(page, peer.nickname).click({ button: "right" });
    const menu = rowMenu(page, peer.nickname);
    await expect(menuEntries(menu)).toHaveText([
      "Mark as read",
      `Mute ${peer.nickname}`,
      "Close conversation",
    ]);
    await expect(menu.getByRole("group")).toHaveCount(0);
    await menu.getByRole("menuitem", { name: `Mute ${peer.nickname}` }).click();

    await expect(row(page, peer.nickname)).toHaveAttribute(
      "data-notify-mark",
      "muted",
    );
    await expectBadge(row(page, peer.nickname), "quiet", "1 unread, muted");
    await openConversation(page, peer.nickname);
    await page.getByRole("button", { name: "Notifications: Muted" }).click();
    await expect(
      menuEntries(page.getByRole("menu", { name: /^Notifications for/u })),
    ).toHaveText(["Unmute"]);
    await page.keyboard.press("Escape");

    await openConversation(page, irc.channel);
    await peer.privmsgConfirmed(irc.account, "still a bot");
    await expectBadge(row(page, peer.nickname), "quiet", "1 unread, muted");
    await expectBadge(
      row(page, friend.nickname),
      "mention",
      "1 unread, including mentions",
    );
    await restAwayFromSidebar(page);
    await capture(page, "direct");
    await nativeFeelAudit(page);
  });

  test("changes a channel's level from the keyboard alone", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("keys");
    await irc.peer("keys", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);

    await row(page, lounge).focus();
    await page.keyboard.press("Shift+F10");
    const menu = rowMenu(page, lounge);
    await expect(
      menu.getByRole("menuitem", { name: `Mute ${lounge}` }),
    ).toBeFocused();
    for (let step = 0; step < 4; step += 1)
      await page.keyboard.press("ArrowDown");
    await expect(
      menu.getByRole("menuitemradio", { name: "Nothing" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(row(page, lounge)).toBeFocused();
    await expect(
      page.getByRole("paragraph").filter({ hasText: /\S/u }),
    ).toHaveCount(0);

    await page.keyboard.press("ContextMenu");
    await expect(checkedChoice(menu)).toHaveText(["Nothing"]);
    await expect(
      menu.getByRole("menuitem", { name: `Mute ${lounge}` }),
    ).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(
      menu.getByRole("menuitem", { name: "Leave channel" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(row(page, lounge)).toBeFocused();
    await nativeFeelAudit(page);
  });

  test("mutes the open conversation and opens Notification settings from the palette", async ({
    page,
    irc,
  }) => {
    const lounge = irc.channelNamed("palette");
    await irc.peer("palette", [irc.channel, lounge]);
    await openChannels(page, irc, [lounge]);
    await openConversation(page, lounge);

    await runFromPalette(page, "Mute conversation");
    await expect(row(page, lounge)).toHaveAttribute(
      "data-notify-mark",
      "muted",
    );
    await expect(
      page.getByRole("button", { name: "Notifications: Muted" }),
    ).toBeVisible();

    await runFromPalette(page, "Unmute conversation");
    await expect(row(page, lounge)).not.toHaveAttribute("data-notify-mark");

    await runFromPalette(page, "Notification settings");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings).toBeVisible();
    await expect(
      settings.getByRole("button", { name: /^Notifications/u }),
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();
    await nativeFeelAudit(page);
  });
});

async function runFromPalette(page: Page, title: string): Promise<void> {
  await page.getByRole("textbox", { name: /^Message / }).focus();
  await page.keyboard.press("Control+Shift+.");
  const query = page.getByRole("combobox", { name: "Run a command" });
  await expect(query).toBeFocused();
  await query.fill(`>${title}`);
  await expect(page.getByRole("option").first()).toContainText(title);
  await query.press("Enter");
  await expect(query).toBeHidden();
}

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

/** Leaves the rows unhovered and unfocused, so each shows its count rather than its close button. */
async function restAwayFromSidebar(page: Page): Promise<void> {
  await page.mouse.move(700, 300);
  await page.getByRole("textbox", { name: /^Message / }).focus();
}

function sidebar(page: Page): Locator {
  return page.getByRole("complementary", { name: "Channel list" });
}

function row(page: Page, name: string): Locator {
  return sidebar(page).getByRole("button", {
    name: new RegExp(`^${escapeRegex(name)}(?:,|$)`, "u"),
  });
}

function rowMenu(page: Page, name: string): Locator {
  return page.getByRole("menu", { name: `Actions for ${name}` });
}

async function chooseFromRowMenu(
  page: Page,
  name: string,
  item: string,
): Promise<void> {
  await row(page, name).click({ button: "right" });
  await rowMenu(page, name).getByRole("menuitem", { name: item }).click();
}

function menuEntries(menu: Locator): Locator {
  return menu.locator("[role^='menuitem']");
}

function checkedChoice(menu: Locator): Locator {
  return menu.locator("[role='menuitemradio'][aria-checked='true']");
}

async function expectBadge(
  conversation: Locator,
  kind: string,
  label: string,
): Promise<void> {
  const badge = conversation.locator("[data-badge-kind]");
  await expect(badge).toHaveAttribute("data-badge-kind", kind);
  await expect(badge).toHaveAttribute("aria-label", label);
}

async function expectColour(
  page: Page,
  target: Locator,
  token: `--wl-${string}`,
): Promise<void> {
  await expect(target).toHaveCSS("color", await tokenColor(page, token));
}

/** The window in light and dark, for comparing with the mockup. */
async function capture(page: Page, name: string): Promise<void> {
  await mkdir(screenshots, { recursive: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      scheme === "dark" ? "lounge-night" : "lounge",
    );
    await screenshotWithInter(sidebar(page), {
      path: path.join(screenshots, `${name}-${scheme}.png`),
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

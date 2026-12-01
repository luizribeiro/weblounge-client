import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import {
  addExceptions,
  exceptionRows,
  loadWithRules,
  openWithConversations,
  trackNotifyEngine,
} from "./notify-rules";
import { choice, settingsScreenshot } from "./settings-fixture";
import { expectSettled } from "./settled";

async function openNotifications(page: Page, summary: string): Promise<void> {
  await page
    .getByRole("region", { name: "Chats" })
    .getByRole("button", { name: "Settings" })
    .tap();
  const row = page.getByRole("button", { name: /^Notifications/u });
  await expect(row).toContainText(summary);
  await row.tap();
  await expect(
    page.getByRole("heading", { name: "Notifications" }),
  ).toBeVisible();
  await expectSettled(page);
}

/** Opens an exception's Notifications page from Settings. */
async function openException(
  settings: Locator,
  name: string,
  value: string,
): Promise<Locator> {
  await settings.getByRole("button", { name: `${name} ${value}` }).tap();
  const picker = settings.page().locator("[data-mobile-notify]");
  await expect(picker.getByText(name, { exact: true })).toBeVisible();
  await expectSettled(settings.page());
  return picker;
}

async function backToSettings(picker: Locator): Promise<void> {
  await picker.getByRole("button", { name: "Back" }).tap();
  await expect(picker).toHaveCount(0);
}

async function toggle(picker: Locator, name: string, on: boolean) {
  const mute = picker.getByRole("switch", { name });
  await mute.tap();
  await expect(mute).toHaveAttribute("aria-checked", String(on));
}

test.describe("phone Settings → Notifications against local Ergo", () => {
  test("changes the level, resets exceptions from their pages and keeps them", async ({
    irc,
    page,
  }) => {
    await trackNotifyEngine(page);
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
    const chats = page.getByRole("region", { name: "Chats" });
    const conversations = await openWithConversations(page, irc, chats);
    const { ops, bender } = conversations;
    await openNotifications(page, "Mentions & DMs");
    const settings = page.locator("[data-mobile-settings='notifications']");

    await expect(
      settings.getByRole("radio", { name: "Mentions", exact: true }),
    ).toBeChecked();
    await choice(page, "Every message").tap();
    await expect(
      settings.getByRole("radio", { name: "Every message" }),
    ).toBeChecked();
    await addExceptions(page, irc, conversations);
    await expect(exceptionRows(settings)).toHaveText([
      `${ops} Mentions only ›`,
      `${irc.channel} Muted ›`,
      `${bender} Muted ›`,
    ]);
    await expectSettled(page);
    await nativeFeelAudit(page);
    await settingsScreenshot(settings, "notify-phone-light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      "lounge-night",
    );
    await expectSettled(page);
    await settingsScreenshot(settings, "notify-phone-dark");
    await page.emulateMedia({ colorScheme: "light" });

    const channelPage = await openException(settings, irc.channel, "Muted");
    await expect(
      channelPage.getByRole("radio", { name: "Default" }),
    ).toBeChecked();
    await toggle(channelPage, `Mute ${irc.channel}`, false);
    await backToSettings(channelPage);
    await expect(exceptionRows(settings)).toHaveText([
      `${ops} Mentions only ›`,
      `${bender} Muted ›`,
    ]);

    await page.getByRole("button", { name: "Back to Settings" }).tap();
    await page.getByRole("button", { name: "Back to chats" }).tap();
    await chats
      .getByRole("button", { name: new RegExp(`^${bender}`, "u") })
      .dispatchEvent("contextmenu");
    await page.getByRole("button", { name: `Close ${bender}` }).tap();
    await expect(
      chats.getByRole("button", { name: new RegExp(`^${bender}`, "u") }),
    ).toHaveCount(0);
    await openNotifications(page, "Every message");
    const closedPage = await openException(settings, bender, "Muted");
    await expect(closedPage.getByRole("radiogroup")).toHaveCount(0);
    await toggle(closedPage, `Mute ${bender}`, false);
    await toggle(closedPage, `Mute ${bender}`, true);
    await backToSettings(closedPage);
    await expect(exceptionRows(settings)).toHaveText([
      `${ops} Mentions only ›`,
      `${bender} Muted ›`,
    ]);
    const reopened = await openException(settings, bender, "Muted");
    await toggle(reopened, `Mute ${bender}`, false);
    await backToSettings(reopened);
    await expect(exceptionRows(settings)).toHaveText([
      `${ops} Mentions only ›`,
    ]);

    // The app takes its sign-in out of the address, so reloading means loading it again.
    await loadWithRules(page, irc, ops);
    await openNotifications(page, "Every message");
    await expect(
      settings.getByRole("radio", { name: "Every message" }),
    ).toBeChecked();
    await expect(exceptionRows(settings)).toHaveText([
      `${ops} Mentions only ›`,
    ]);
    const opsPage = await openException(settings, ops, "Mentions only");
    await toggle(opsPage, `Mute ${ops}`, true);
    await choice(page, "Default").tap();
    await expect(opsPage.getByRole("radio", { name: "Default" })).toBeChecked();
    await toggle(opsPage, `Mute ${ops}`, false);
    await backToSettings(opsPage);
    await expect(
      settings.getByRole("list", { name: "Exceptions" }),
    ).toHaveCount(0);
  });
});

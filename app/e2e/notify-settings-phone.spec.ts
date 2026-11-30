import type { Page } from "@playwright/test";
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

test.describe("phone Settings → Notifications against local Ergo", () => {
  test("changes the level, resets exceptions and keeps them", async ({
    irc,
    page,
  }) => {
    await trackNotifyEngine(page);
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
    const conversations = await openWithConversations(
      page,
      irc,
      page.getByRole("region", { name: "Chats" }),
    );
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
    const rows = await addExceptions(page, irc, conversations);
    await expect(exceptionRows(settings)).toHaveText(rows);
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

    await settings.getByRole("button", { name: `Reset ${irc.channel}` }).tap();
    await settings.getByRole("button", { name: `Reset ${bender}` }).tap();
    await expect(exceptionRows(settings)).toHaveText([
      `${ops}Mentions onlyReset`,
    ]);
    await page.getByRole("button", { name: "Back to Settings" }).tap();
    await expect(
      page.getByRole("button", { name: /^Notifications/u }),
    ).toContainText("Every message");

    // The app takes its sign-in out of the address, so reloading means loading it again.
    await loadWithRules(page, irc, ops);
    await openNotifications(page, "Every message");
    await expect(
      settings.getByRole("radio", { name: "Every message" }),
    ).toBeChecked();
    await expect(exceptionRows(settings)).toHaveText([
      `${ops}Mentions onlyReset`,
    ]);
    await settings.getByRole("button", { name: `Reset ${ops}` }).tap();
    await expect(
      settings.getByRole("list", { name: "Exceptions" }),
    ).toHaveCount(0);
    await nativeFeelAudit(page);
  });
});

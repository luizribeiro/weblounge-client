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
import {
  choose,
  openNotificationSettings,
  settingsScreenshot,
} from "./settings-fixture";

test.describe("Settings → Notifications against local Ergo", () => {
  test("changes the level, lists exceptions, resets them and keeps them", async ({
    irc,
    page,
  }) => {
    await trackNotifyEngine(page);
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
    const conversations = await openWithConversations(
      page,
      irc,
      page.getByRole("complementary", { name: "Channel list" }),
    );
    const { ops, bender } = conversations;
    await openNotificationSettings(page);
    const dialog = page.getByRole("dialog", { name: "Settings" });
    const level = dialog.getByRole("radiogroup", { name: "Notify me about" });

    await expect(
      level.getByRole("radio", { name: "Mentions & DMs" }),
    ).toBeChecked();
    await expect(
      dialog.getByRole("heading", { name: /^Notify me about/u }),
    ).toHaveText("Notify me about this device");
    await expect(level).toHaveAccessibleDescription(
      "Channels and DMs can override this. On this network these apply while weblounge is open.",
    );
    await expect(exceptionRows(dialog)).toHaveCount(0);

    await choose(page, "Every message");
    const rows = await addExceptions(page, irc, conversations);
    await expect(exceptionRows(dialog)).toHaveText(rows);
    await expect(
      dialog.getByRole("heading", { name: /^Exceptions/u }),
    ).toHaveText("Exceptions 3");
    await nativeFeelAudit(page);
    await settingsScreenshot(dialog, "notify-desktop-light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      "lounge-night",
    );
    await settingsScreenshot(dialog, "notify-desktop-dark");
    await page.emulateMedia({ colorScheme: "light" });

    await dialog.getByRole("button", { name: `Reset ${irc.channel}` }).click();
    await expect(exceptionRows(dialog)).toHaveText([
      `${ops}Mentions onlyReset`,
      `${bender}MutedReset`,
    ]);
    await expect(
      dialog.getByRole("button", { name: `Reset ${bender}` }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(exceptionRows(dialog)).toHaveText([
      `${ops}Mentions onlyReset`,
    ]);

    // The app takes its sign-in out of the address, so reloading means loading it again.
    await loadWithRules(page, irc, ops);
    await openNotificationSettings(page);
    await expect(
      dialog.getByRole("radio", { name: "Every message" }),
    ).toBeChecked();
    await expect(exceptionRows(dialog)).toHaveText([
      `${ops}Mentions onlyReset`,
    ]);
    await dialog.getByRole("button", { name: `Reset ${ops}` }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("list", { name: "Exceptions" })).toHaveCount(
      0,
    );
    await expect(
      dialog.getByRole("radio", { name: "Every message" }),
    ).toBeFocused();
    await nativeFeelAudit(page);
  });
});

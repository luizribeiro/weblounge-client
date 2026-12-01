import type { Page } from "@playwright/test";
import { expect, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import { conversationRowIds, directRow, row } from "./sidebar-rows";
import { emulateSeamlessMacApp, windowCalls } from "./window-controls";

test.describe("Mac app ⌘W against local Ergo", () => {
  test.skip(
    process.env.WEBLOUNGE_E2E_ERGO !== "1",
    "requires the flake's local Ergo fixture",
  );

  test.beforeEach(async ({ page }) => {
    await emulateSeamlessMacApp(page);
    await installNativeFeelInstrumentation(page);
  });

  test("closes a DM at once with Undo and opens the row below", async ({
    page,
    irc,
  }) => {
    const extra = irc.channelNamed("cmdw");
    const peer = await irc.peer("cmdw-peer");
    await page.goto(irc.url());
    await join(page, irc.channel, extra);
    await peer.privmsgConfirmed(irc.account, "close me");
    const dm = directRow(page, peer);
    await dm.click();
    await composer(page, peer.nickname).focus();
    const next = await rowAfter(page, await dm.getAttribute("data-buffer-id"));

    await pressCommandW(page);

    await expect(dm).toHaveCount(0);
    await expectOpenedWithComposerFocus(page, next);
    const toast = page
      .getByRole("status")
      .filter({ hasText: `Closed chat with ${peer.nickname}` });
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(dm).toBeVisible();
    await expect(toast).toBeHidden();
    await nativeFeelAudit(page);
    await expect(hideCalls(page)).resolves.toBe(0);
  });

  test("asks before leaving a channel, then opens the row below", async ({
    page,
    irc,
  }) => {
    const extra = irc.channelNamed("cmdw-next");
    const peer = await irc.peer("cmdw-watcher", [irc.channel]);
    await page.goto(irc.url());
    await join(page, irc.channel, extra);
    const home = page.getByRole("button", { name: irc.channel, exact: true });
    await home.click();
    const homeComposer = composer(page, irc.channel);
    await homeComposer.focus();
    const next = await rowAfter(
      page,
      await home.getAttribute("data-buffer-id"),
    );
    const confirmation = page.getByRole("alertdialog", {
      name: `Leave ${irc.channel}?`,
    });

    await pressCommandW(page);
    await expect(confirmation).toBeVisible();
    await nativeFeelAudit(page);
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).toBeHidden();
    await expect(homeComposer).toBeFocused();
    await expect(home).toBeVisible();

    await pressCommandW(page);
    await expect(confirmation).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirmation).toBeHidden();
    await expect(homeComposer).toBeFocused();
    await expect(home).toBeVisible();

    await pressCommandW(page);
    await expect(
      confirmation.getByRole("button", { name: "Leave" }),
    ).toBeFocused();
    const parted = peer.waitForNextPart(irc.channel, irc.account);
    await page.keyboard.press("Enter");
    await parted;
    await expect(home).toHaveCount(0);
    await expectOpenedWithComposerFocus(page, next);
    await expect(hideCalls(page)).resolves.toBe(0);
  });

  test("closes Settings first and hides the window from the server row", async ({
    page,
    irc,
  }) => {
    await page.goto(irc.url());
    const home = page.getByRole("button", { name: irc.channel, exact: true });
    await home.click();
    await page.keyboard.press("Meta+Comma");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings).toBeVisible();

    await pressCommandW(page);
    await expect(settings).toBeHidden();
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(hideCalls(page)).resolves.toBe(0);

    const serverRow = page.locator("[data-network-state]");
    await serverRow.click();
    await expect(serverRow).toHaveAttribute("aria-current", "page");
    await pressCommandW(page);
    await expect.poll(() => hideCalls(page)).toBe(1);
    await expect(home).toBeVisible();
  });
});

async function hideCalls(page: Page): Promise<number> {
  const calls = await windowCalls(page);
  return calls.filter((call) => call.command === "plugin:window|hide").length;
}

async function expectOpenedWithComposerFocus(
  page: Page,
  bufferId: string | undefined,
): Promise<void> {
  await expect(row(page, bufferId)).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("textbox", { name: /^Message / })).toBeFocused();
}

async function pressCommandW(page: Page): Promise<void> {
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("weblounge:action", { detail: "buffer.close" }),
    ),
  );
}

function composer(page: Page, title: string) {
  return page.getByRole("textbox", { name: `Message ${title}` });
}

async function join(page: Page, home: string, channel: string): Promise<void> {
  await page.getByRole("button", { name: home, exact: true }).click();
  const homeComposer = composer(page, home);
  await homeComposer.fill(`/join ${channel}`);
  await homeComposer.press("Enter");
  await expect(page.getByRole("heading", { name: channel })).toBeVisible();
}

async function rowAfter(
  page: Page,
  bufferId: string | null,
): Promise<string | undefined> {
  const ids = await conversationRowIds(page);
  const index = ids.indexOf(bufferId ?? "");
  return ids[index + 1] ?? ids[index - 1];
}

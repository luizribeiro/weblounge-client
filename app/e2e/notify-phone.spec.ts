import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import {
  expectOffset,
  expectRevealed,
  longPress,
  pointer,
  rowFor,
  tapAction,
  wrapperFor,
} from "./chat-row-gestures";
import { expect, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import { loadWithRules, trackNotifyEngine } from "./notify-rules";
import { choice } from "./settings-fixture";
import { backToChatList, expectSettled } from "./settled";
import { screenshotInThemes } from "./theme-screenshots";

const screenshots = path.join(
  process.cwd(),
  "e2e",
  "screenshots",
  "notify-phone",
);

test.describe("phone notification controls against local Ergo", () => {
  test.beforeEach(async ({ page }) => {
    await trackNotifyEngine(page);
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
  });

  test("swipe Mute dims a channel with a grey count and Unmute restores it", async ({
    browserName,
    irc,
    page,
  }) => {
    const channel = irc.channelNamed("swipe-mute");
    await loadWithRules(page, irc, channel);
    const peer = await irc.peer("chatty", [channel]);
    await peer.privmsgConfirmed(channel, "anyone up for the meetup?");
    await peer.privmsgConfirmed(channel, "gif gif gif");
    const row = rowFor(page, channel);
    await expect(row).toHaveAccessibleName(`${channel}, 2 unread`);
    const wrapper = wrapperFor(row);
    await expectSettled(page);

    await swipeOpen(wrapper);
    await expect(wrapper.locator("[data-swipe-action]")).toHaveText([
      "Read",
      "Mute",
      "Leave",
    ]);
    await capture(page, browserName, "swipe-open");
    await tapAction(page, wrapper, "Mute");
    await expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
    await expectOffset(wrapper, 0);
    await expect(row).toHaveAttribute("data-notify-mark", "muted");
    await expect(row).toHaveAccessibleName(`${channel}, 2 unread, muted`);
    await expectGreyCount(row);
    await expect(page.getByText(`${channel} muted`)).toBeAttached();
    await expectSettled(page);
    await capture(page, browserName, "muted-row");

    await peer.privmsgConfirmed(channel, `${irc.account}: still there?`);
    await expect(row.locator("[data-badge-kind]")).toHaveAttribute(
      "data-badge-kind",
      "mention",
    );
    await expect(row).toHaveAttribute("data-notify-mark", "muted");
    await nativeFeelAudit(page);

    await swipeOpen(wrapper);
    await expect(wrapper.locator("[data-swipe-action]")).toHaveText([
      "Read",
      "Unmute",
      "Leave",
    ]);
    await tapAction(page, wrapper, "Unmute");
    await expect(row).not.toHaveAttribute("data-notify-mark");
    await expect(row).toHaveAccessibleName(
      `${channel}, 3 unread, including mentions`,
    );
  });

  test("the three swipe actions fit on small and large phones", async ({
    irc,
    page,
  }) => {
    await loadWithRules(page, irc, irc.channel);
    const wrapper = wrapperFor(rowFor(page, irc.channel));
    for (const width of [320, 375, 402]) {
      await page.setViewportSize({ width, height: 700 });
      await expectSettled(page);
      await swipeOpen(wrapper);
      await expectActionsFit(page, wrapper, width);
      await rowFor(page, irc.channel).tap();
      await expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
    }
  });

  test("long-press → Notifications → Mentions only marks the row with @", async ({
    browserName,
    irc,
    page,
  }) => {
    const channel = irc.channelNamed("long-press");
    await loadWithRules(page, irc, channel);
    const wrapper = wrapperFor(rowFor(page, channel));
    await expectSettled(page);

    const sheet = await longPress(page, wrapper, channel);
    await expect(sheet.locator("[data-chat-action]")).toHaveText([
      "Mark as read",
      "Mute",
      "Notifications Default ›",
      `Leave ${channel}`,
    ]);
    await capture(page, browserName, "long-press-sheet");
    await sheet.getByRole("button", { name: "Notifications Default" }).tap();
    const picker = await expectPicker(page, channel);
    await capture(page, browserName, "picker-channel");
    await nativeFeelAudit(page);
    await choice(page, "Mentions only").tap();
    await expect(
      picker.getByRole("radio", { name: "Mentions only" }),
    ).toBeChecked();
    await picker.getByRole("button", { name: "Back" }).tap();
    await expect(picker).toHaveCount(0);

    const row = rowFor(page, channel);
    await expect(row).toHaveAttribute("data-notify-mark", "mentions");
    await expect(row.locator("[data-icon='at']")).toBeVisible();
    await expect(row).toHaveAccessibleName(`${channel}, mentions only`);
  });

  test("channel details open the picker, and a DM mutes from its sheet", async ({
    browserName,
    irc,
    page,
  }) => {
    const channel = irc.channelNamed("details");
    await loadWithRules(page, irc, channel);
    await openChat(page, channel);
    await page
      .getByRole("button", { name: `Show details for ${channel}` })
      .tap();
    const details = page.getByRole("dialog", {
      name: `Details for ${channel}`,
    });
    await details.getByRole("button", { name: "Notifications Default" }).tap();
    const picker = await expectPicker(page, channel);
    await choice(page, "Nothing").tap();
    await expect(picker.getByRole("radio", { name: "Nothing" })).toBeChecked();
    await picker.getByRole("button", { name: "Back" }).tap();
    await expect(
      page.getByRole("textbox", { name: `Message ${channel}` }),
    ).toBeVisible();
    await backToChatList(page, channel);

    const bender = await irc.peer("bender", []);
    bender.privmsg(irc.account, "triaged 3 items");
    const direct = rowFor(page, bender.nickname);
    await expect(direct).toBeVisible();
    await expectSettled(page);
    const sheet = await longPress(page, wrapperFor(direct), bender.nickname);
    await expect(sheet.locator("[data-chat-action]")).toHaveText([
      "Mark as read",
      "Mute",
      `Close ${bender.nickname}`,
    ]);
    await capture(page, browserName, "long-press-sheet-direct");
    await sheet.getByRole("button", { name: "Mute", exact: true }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(direct).toHaveAttribute("data-notify-mark", "muted");
    await expectGreyCount(direct);
    await nativeFeelAudit(page);

    const directSheet = await longPress(
      page,
      wrapperFor(direct),
      bender.nickname,
    );
    await expect(
      directSheet.getByRole("button", { name: "Unmute" }),
    ).toBeVisible();
    await directSheet.getByRole("button", { name: "Cancel" }).tap();
  });
});

async function swipeOpen(wrapper: Locator): Promise<void> {
  await pointer(wrapper, "pointerdown", 0, 1_000);
  await pointer(wrapper, "pointermove", 60, 1_040);
  await pointer(wrapper, "pointermove", 120, 1_080);
  await pointer(wrapper, "pointerup", 120, 1_088);
  await expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
  await expectRevealed(wrapper);
}

/** A quiet count is grey: the muted text colour, on no fill. */
async function expectGreyCount(row: Locator): Promise<void> {
  const badge = row.locator("[data-badge-kind]");
  await expect(badge).toHaveAttribute("data-badge-kind", "quiet");
  const colours = await badge.evaluate((element) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--wl-color-muted)";
    element.append(probe);
    const muted = getComputedStyle(probe).color;
    probe.remove();
    const style = getComputedStyle(element);
    return { color: style.color, fill: style.backgroundColor, muted };
  });
  expect(colours.color).toBe(colours.muted);
  expect(colours.fill).toBe("rgba(0, 0, 0, 0)");
}

/** Every action sits inside the phone, its label unclipped, with part of the row still showing. */
async function expectActionsFit(
  page: Page,
  wrapper: Locator,
  width: number,
): Promise<void> {
  const layout = await wrapper.evaluate((element) => {
    const row = element.querySelector("[data-buffer-id]");
    return {
      actions: [...element.querySelectorAll("[data-swipe-action]")].map(
        (button) => {
          const box = button.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            clipped: button.scrollWidth > button.clientWidth,
          };
        },
      ),
      rowRight: row?.getBoundingClientRect().right ?? 0,
    };
  });
  expect(layout.actions).toHaveLength(3);
  for (const action of layout.actions) {
    expect(action.left).toBeGreaterThanOrEqual(0);
    expect(action.right).toBeLessThanOrEqual(width);
    expect(action.clipped).toBe(false);
  }
  expect(layout.rowRight).toBeGreaterThanOrEqual(width * 0.35);
  expect(page.viewportSize()?.width).toBe(width);
}

async function expectPicker(page: Page, title: string): Promise<Locator> {
  const picker = page.locator("[data-mobile-notify]");
  await expect(
    picker.getByRole("heading", { name: "Notifications" }),
  ).toBeVisible();
  await expect(picker.getByText(title, { exact: true })).toBeVisible();
  await expectSettled(page);
  return picker;
}

async function openChat(page: Page, title: string): Promise<void> {
  await rowFor(page, title).tap();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expectSettled(page, { conversation: title });
}

async function capture(
  page: Page,
  browserName: string,
  name: string,
): Promise<void> {
  if (browserName !== "webkit") return;
  await screenshotInThemes(
    page,
    page.locator("[data-mobile-shell]"),
    screenshots,
    name,
  );
}

import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { captureHistoryWire, sentWireLines } from "./history-wire-fixture";
import { screenshotWithInter } from "./inter-font";
import { expect, test } from "./irc-fixture";
import {
  installNativeFeelInstrumentation,
  nativeFeelAudit,
} from "./native-feel-audit";
import { expectSettled } from "./settled";
import { directRow, emulateMacApp, emulatePlatform } from "./sidebar-rows";

const screenshotDirectory = path.join(
  process.cwd(),
  "..",
  "screenshots",
  "open-panel",
);

test.describe("open a conversation against local Ergo", () => {
  test("joins a listed channel, creates a new one and shows a refusal", async ({
    page,
    irc,
  }) => {
    const listed = irc.channelNamed("listed");
    const closed = irc.channelNamed("closed");
    const created = irc.channelNamed("created");
    const host = await irc.peer("host", [listed, closed]);
    await host.topic(listed, `a listed room ${irc.id}`);
    await host.mode(closed, "+i");
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(irc.url());
    await expectSettled(page, { conversation: irc.channel });

    const query = await openPanel(page, "Control+Alt+K");
    await expect(
      panelResults(page).locator('[data-open-row="channel"]').first(),
    ).toBeVisible();
    await capture(page, "opened");

    await query.pressSequentially(listed.slice(1));
    const row = panelResults(page).getByRole("option", {
      name: `${listed}, a listed room ${irc.id}, 1 user`,
    });
    await expect(row).toBeVisible();
    await expect(row.locator("[data-omnibar-slot]")).toHaveText("1");
    await expect(panelResults(page)).toHaveAttribute("aria-busy", "false");
    await nativeFeelAudit(page);
    await capture(page, "typing");
    await query.press("Enter");
    await expect(page.getByRole("heading", { name: listed })).toBeVisible();
    await expect(openPanelDialog(page)).toHaveCount(0);
    await expect(composer(page, listed)).toBeFocused();

    await (await openPanel(page, "Control+Alt+K")).fill(`+${created}`);
    await panelResults(page)
      .getByRole("option", { name: `${created}, new channel` })
      .click();
    await expect(page.getByRole("heading", { name: created })).toBeVisible();
    await expect(page.getByRole("button", { name: created })).toBeVisible();

    await (await openPanel(page, "Control+Alt+K")).fill(`+${closed}`);
    await panelResults(page)
      .getByRole("option", { name: new RegExp(`^${closed}`, "u") })
      .press("Enter");
    await expect(
      page.getByText(`Couldn't join ${closed}: that channel isn't available.`),
    ).toBeVisible();
    await expect(composer(page, created)).toBeFocused();
  });

  test("messages a confirmed nick after one WHO and finds no one else", async ({
    page,
    irc,
  }) => {
    const stranger = await irc.peer("x", []);
    expect(stranger.nickname).toHaveLength(10);
    await captureHistoryWire(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(irc.url());
    await expectSettled(page, { conversation: irc.channel });

    const query = await openPanel(page, "Control+Alt+K");
    await query.pressSequentially(stranger.nickname);
    const person = panelResults(page).getByRole("option", {
      name: `${stranger.nickname}, online`,
    });
    await expect(person).toBeVisible();
    await expect(person.locator("[data-presence-dot]")).toHaveAttribute(
      "data-presence",
      "online",
    );
    expect(await nickWhoLines(page)).toEqual([
      expect.stringContaining(`WHO ${stranger.nickname}`),
    ]);
    await capture(page, "confirmed");
    await query.press("Enter");
    await expect(
      page.getByRole("heading", { name: stranger.nickname }),
    ).toBeVisible();

    const unknown = `zz${irc.id}`;
    await (await openPanel(page, "Control+Alt+K")).fill(`+${unknown}`);
    await expect(panelResults(page)).toHaveText("Nothing matches");
    await expect(openPanelDialog(page).getByRole("status")).toHaveText(
      "Nothing matches",
    );
  });

  test("falls through from Jump to and switches modes in place", async ({
    page,
    irc,
  }) => {
    const stranger = await irc.peer("fall", []);
    await installNativeFeelInstrumentation(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(irc.url());
    await expectSettled(page, { conversation: irc.channel });

    await page.keyboard.press("Control+K");
    const jump = page.getByRole("combobox", { name: "Jump to" });
    await jump.fill(stranger.nickname);
    const person = page
      .getByRole("listbox", { name: "Conversations" })
      .getByRole("option", { name: `${stranger.nickname}, online` });
    await expect(person).toBeVisible();
    await expect(
      page.getByRole("listbox", { name: "Conversations" }),
    ).toHaveAttribute("aria-busy", "false");
    await nativeFeelAudit(page);
    await capture(page, "fallthrough", "Quick switcher");
    await jump.press("Enter");
    await expect(
      page.getByRole("heading", { name: stranger.nickname }),
    ).toBeVisible();

    await page.keyboard.press("Control+K");
    await jump.fill("+");
    const search = page.getByRole("combobox", {
      name: "Search channels and people",
    });
    await expect(search).toBeFocused();
    await search.press("Backspace");
    await expect(jump).toHaveValue("");

    await jump.fill(">open a conv");
    const action = page.getByRole("option", { name: /Open a conversation/u });
    await expect(action.locator("[data-key]")).toHaveText(["Ctrl", "Alt", "K"]);
    await action.press("Enter");
    await expect(search).toHaveValue("+");
  });

  test("keeps the dialog and a filled list while a typed plus enters open mode", async ({
    page,
    irc,
  }) => {
    const listed = irc.channelNamed("listed");
    await irc.peer("host", [listed]);
    await installNativeFeelInstrumentation(page);
    await page.goto(irc.url());
    await expectSettled(page, { conversation: irc.channel });

    await page.keyboard.press("Control+K");
    const jump = page.getByRole("combobox", { name: "Jump to" });
    await expect(jump).toBeFocused();
    await expect(
      page.getByRole("listbox", { name: "Conversations" }).getByRole("option"),
    ).not.toHaveCount(0);
    await watchOmnibar(page);

    await jump.press("+");
    await expect(
      panelResults(page).getByRole("option", {
        name: new RegExp(`^${listed}`, "u"),
      }),
    ).toBeVisible();
    await expect(panelResults(page)).toHaveAttribute("aria-busy", "false");
    expect(await omnibarChanges(page)).toEqual({
      dialogReplaced: false,
      listReplaced: false,
      emptyListLabels: [],
    });
    await nativeFeelAudit(page);
  });

  test("suggests online channel members but not someone whose DM is open", async ({
    page,
    irc,
  }) => {
    const around = await irc.peer("around");
    const talking = await irc.peer("talking");
    await installNativeFeelInstrumentation(page);
    await page.goto(irc.url());
    await expectSettled(page, { conversation: irc.channel });
    for (const peer of [around, talking])
      await peer.privmsgConfirmed(irc.channel, `${peer.nickname} is here`);
    await expect(page.getByText(`${talking.nickname} is here`)).toBeVisible();
    await talking.privmsgConfirmed(irc.account, "already chatting");
    await expect(directRow(page, talking)).toBeVisible();
    await expectSettled(page, { conversation: irc.channel });

    const query = await openPanel(page, "Control+Alt+K");
    await expect(
      panelResults(page).getByRole("option", {
        name: `${around.nickname}, online`,
      }),
    ).toBeVisible();
    await expect(
      panelResults(page).locator('[data-open-row="person"]'),
    ).toHaveCount(1);

    await query.pressSequentially(talking.nickname);
    await expect(
      panelResults(page).getByRole("option", {
        name: `${talking.nickname}, online`,
      }),
    ).toBeVisible();
    await expect(panelResults(page)).toHaveAttribute("aria-busy", "false");
    await nativeFeelAudit(page);
  });

  for (const { shell, setUp, chord } of [
    { shell: "the Mac web", setUp: emulateMacWeb, chord: "Meta+Shift+K" },
    { shell: "the Mac app", setUp: emulateMacApp, chord: "Meta+T" },
  ]) {
    test(`opens with ${chord} in ${shell}`, async ({ page, irc }) => {
      await setUp(page);
      await page.goto(irc.url());
      await expectSettled(page, { conversation: irc.channel });

      await expect(await openPanel(page, chord)).toHaveValue("+");
    });
  }
});

async function openPanel(page: Page, chord: string): Promise<Locator> {
  await page.keyboard.press(chord);
  const query = page.getByRole("combobox", {
    name: "Search channels and people",
  });
  await expect(query).toBeFocused();
  await expect(query).toHaveValue("+");
  return query;
}

interface OmnibarChanges {
  readonly dialogReplaced: boolean;
  readonly listReplaced: boolean;
  readonly emptyListLabels: readonly string[];
}

/** Checks the omnibar after every DOM change, before the browser can paint it. */
async function watchOmnibar(page: Page): Promise<void> {
  await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const list = document.getElementById("omnibar-results");
    const changes = {
      dialogReplaced: false,
      listReplaced: false,
      emptyListLabels: [] as string[],
    };
    const observer = new MutationObserver(() => {
      const current = document.getElementById("omnibar-results");
      if (document.querySelector('[role="dialog"]') !== dialog)
        changes.dialogReplaced = true;
      if (current !== list) changes.listReplaced = true;
      if (current?.childElementCount === 0)
        changes.emptyListLabels.push(current.getAttribute("aria-label") ?? "");
    });
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
    });
    Reflect.set(window, "__omnibarChanges", changes);
    Reflect.set(window, "__omnibarObserver", observer);
  });
}

async function omnibarChanges(page: Page): Promise<OmnibarChanges> {
  return page.evaluate(() => {
    const observer = Reflect.get(window, "__omnibarObserver");
    if (observer instanceof MutationObserver) observer.disconnect();
    return Reflect.get(window, "__omnibarChanges") as OmnibarChanges;
  });
}

function composer(page: Page, conversation: string): Locator {
  return page.getByRole("textbox", { name: `Message ${conversation}` });
}

function openPanelDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "Open a conversation" });
}

function panelResults(page: Page): Locator {
  return page.getByRole("listbox", { name: "Channels and people" });
}

function emulateMacWeb(page: Page): Promise<void> {
  return emulatePlatform(page, "MacIntel");
}

async function nickWhoLines(page: Page): Promise<string[]> {
  return (await sentWireLines(page))
    .map(({ line }) => line)
    .filter((line) => /(?:^| )WHO [^#&]/u.test(line));
}

async function capture(
  page: Page,
  name: string,
  dialog = "Open a conversation",
): Promise<void> {
  await mkdir(screenshotDirectory, { recursive: true });
  const target = page.getByRole("dialog", { name: dialog });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await screenshotWithInter(target, {
      path: path.join(screenshotDirectory, `${name}-${scheme}.png`),
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

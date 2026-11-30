import type { BrowserContext, Page } from "@playwright/test";
import {
  closeEngineDatabase,
  ENGINE_DATABASE_NAME,
  ENGINE_DATABASE_STORES,
  ENGINE_DATABASE_VERSION,
  openEngineDatabase,
  snapshotRow,
} from "./engine-database";
import { IrcClient } from "./irc-client";
import { expect, test } from "./irc-fixture";
import { deliverPush, deliverPushes } from "./push-delivery";
import { waitForServiceWorkerControl } from "./service-worker-control";
import { escapeRegex } from "./sidebar-rows";
import { deliverStablePushBatch } from "./stable-push-batch";
import {
  notificationPromptDismissed,
  trackDedicatedEngine,
} from "./tracked-engine-worker";

const routeId = "route-push-e2e";
const pushHarnessScope = "/e2e/push-events/";

test("leaves a fresh engine database for the engine to create", async ({
  context,
  page,
}) => {
  test.skip(
    process.env.WEBLOUNGE_E2E_DEV === "1",
    "the service worker is intentionally disabled in development",
  );
  await page.route("**/push-fresh", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("/push-fresh");
  await context.grantPermissions(["notifications"], {
    origin: new URL(page.url()).origin,
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/service-worker.js", {
      scope: "/",
    });
  });
  await waitForServiceWorkerControl(page);
  const envelope = await seedRouteAndEncrypt(
    page,
    "@time=2026-11-03T12:34:56.789Z;msgid=fresh-push :mel!m@example.test PRIVMSG #lounge :hello before engine storage",
  );

  await deliverPush(context, page, envelope);
  await expect.poll(() => notifications(page)).toHaveLength(1);
  await trackDedicatedEngine(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "weblounge" })).toBeVisible();

  await expect(notificationPromptDismissed(page)).resolves.toBe(false);
  const database = await openEngineDatabase(page);
  try {
    await expect(
      database.evaluate((value) => ({
        name: value.name,
        stores: Array.from(value.objectStoreNames),
        version: value.version,
      })),
    ).resolves.toEqual({
      name: ENGINE_DATABASE_NAME,
      stores: [...ENGINE_DATABASE_STORES],
      version: ENGINE_DATABASE_VERSION,
    });
  } finally {
    await closeEngineDatabase(database);
  }
});

async function prepareServiceWorker(
  context: BrowserContext,
  page: Page,
): Promise<void> {
  test.skip(
    process.env.WEBLOUNGE_E2E_DEV === "1",
    "the service worker is intentionally disabled in development",
  );
  await context.grantPermissions(["notifications"]);
  await page.goto("/");
  await waitForServiceWorkerControl(page);
}

function capturePushErrors(context: BrowserContext): string[] {
  const errors: string[] = [];
  context.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" && text.startsWith("push delivery failed")) {
      errors.push(text);
    }
  });
  return errors;
}

test("decrypts a real envelope into one routed notification", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const line =
    "@time=2026-11-03T12:34:56.789Z;msgid=push-one :mel!m@example.test PRIVMSG #lounge :hello from push";
  const envelope = await seedRouteAndEncrypt(page, line);

  await deliverPush(context, page, envelope);

  await expect
    .poll(() => notifications(page))
    .toEqual([
      {
        title: "mel in #lounge",
        body: "hello from push",
        tag: "Lounge/#lounge chatter",
        route: "/Lounge/lounge",
      },
    ]);
});

test("shows a delivered push in the in-app push debug overlay", async ({
  context,
  page,
}) => {
  await installNotificationTapEngine(context);
  await prepareServiceWorker(context, page);
  const distinctiveText = "overlay-private-message-7f31";
  const envelope = await seedRouteAndEncrypt(
    page,
    `@time=2026-11-03T12:34:56.789Z;msgid=overlay-private-msgid-5a82 :private-nick!p@example.test PRIVMSG #private-channel :${distinctiveText}`,
  );

  await deliverPush(context, page, envelope);
  const composer = page.getByRole("textbox", { name: /^Message /u });
  if ((await composer.count()) === 0) {
    await page.getByRole("button", { name: "#home" }).click();
  }
  await composer.fill("/debug push");
  await composer.press("Enter");

  const overlay = page.locator("[data-debug-overlay]");
  await expect(overlay).toContainText("outcome=real-notification");
  await expect(overlay).toContainText("stages=envelope-decode:");
  await expect(overlay).toContainText("notification-show:");
  await expect(overlay).not.toContainText(distinctiveText);
  await expect(overlay).not.toContainText("overlay-private-msgid-5a82");
  await expect(overlay).not.toContainText("private-nick");
  await expect(overlay).not.toContainText("#private-channel");
  await expect(
    overlay.getByRole("button", { name: "Copy push log" }),
  ).toBeVisible();
});

test("re-shows a duplicate msgid without incrementing its badge", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const prefix =
    "@time=2026-11-03T12:34:56.789Z;msgid=push-duplicate :mel!m@example.test PRIVMSG #lounge :";
  await deliverPush(
    context,
    page,
    await seedRouteAndEncrypt(page, `${prefix}first delivery`),
  );
  await expect.poll(() => notifications(page)).toHaveLength(1);

  await deliverPush(
    context,
    page,
    await seedRouteAndEncrypt(page, `${prefix}second delivery`),
  );

  await expect
    .poll(() => notifications(page))
    .toEqual([
      {
        title: "mel in #lounge",
        body: "second delivery",
        tag: "Lounge/#lounge chatter",
        route: "/Lounge/lounge",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(1);
});

test("collapses a busy DM without native tag replacement", async ({
  browserName,
  context,
  page,
}) => {
  const scope = await preparePushEventHarness(context, page);
  const envelopes = await seedRouteAndEncryptMany(page, [
    "@time=2026-11-05T12:34:56.787Z;msgid=iris-one :iris!i@example.test PRIVMSG weblounge :first from iris",
    "@time=2026-11-05T12:34:56.788Z;msgid=iris-two :iris!i@example.test PRIVMSG weblounge :second from iris",
    "@time=2026-11-05T12:34:56.789Z;msgid=iris-three :iris!i@example.test PRIVMSG weblounge :latest from iris",
  ]);

  for (const envelope of envelopes) {
    await deliverBrowserPush(
      browserName,
      context,
      page,
      scope,
      envelope,
      0,
      false,
    );
  }

  await expect
    .poll(() => notifications(page, scope))
    .toEqual([
      {
        title: "iris",
        body: "latest from iris\n· 3 new messages",
        tag: "Lounge/iris",
        route: "/Lounge/@iris",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(3);
  await expect(
    clickHarnessNotification(page, scope, "closed"),
  ).resolves.toEqual({ openedRoute: "/Lounge/@iris" });
});

for (const nativeTags of [true, false]) {
  test(`stacks pushed chatter into one quiet notification while a mention alerts apart${nativeTags ? "" : " without native tag replacement"}`, async ({
    browserName,
    context,
    page,
  }) => {
    const scope = nativeTags
      ? await prepareServiceWorker(context, page).then(() => "/")
      : await preparePushEventHarness(context, page);
    const at = (minute: string) => `@time=2026-11-30T12:${minute}:00.000Z`;
    const envelopes = await seedRouteAndEncryptMany(page, [
      `${at("00")};msgid=stack-1 :mel!m@example.test PRIVMSG #lounge :lunch anyone?`,
      `${at("01")};msgid=stack-2 :sam!s@example.test PRIVMSG #lounge :pizza?`,
      `${at("02")};msgid=stack-3 :mel!m@example.test PRIVMSG #lounge :tacos it is`,
      `${at("03")};msgid=stack-4 :sam!s@example.test PRIVMSG #lounge :weblounge: you in?`,
      `${at("09")};msgid=stack-5 :mel!m@example.test PRIVMSG #lounge :anyone still here?`,
      ":irc.example.test MARKREAD #lounge timestamp=2026-11-30T12:09:00.000Z",
    ]);
    const chatter = (body: string, silent: boolean) => ({
      tag: "Lounge/#lounge chatter",
      body,
      silent,
      renotify: !silent,
    });
    const mention = {
      tag: "Lounge/#lounge",
      body: "weblounge: you in?\n· 4 new messages",
      silent: false,
      renotify: true,
    };
    const expected = [
      [chatter("lunch anyone?", false)],
      [chatter("pizza?\n· 2 new messages", true)],
      [chatter("tacos it is\n· 3 new messages", true)],
      [mention, chatter("tacos it is\n· 3 new messages", true)],
      [mention, chatter("anyone still here?\n· 5 new messages", false)],
      [],
    ];

    for (const [index, envelope] of envelopes.entries()) {
      await deliverBrowserPush(
        browserName,
        context,
        page,
        scope,
        envelope,
        0,
        nativeTags,
      );
      await expect
        .poll(() => notificationAlerts(page, scope))
        .toEqual(expected[index]);
    }
    await expect.poll(() => storedAppBadge(page)).toBe(0);
  });
}

test("serializes concurrent pushes without closing either notification", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const envelopes = await seedRouteAndEncryptMany(page, [
    "@time=2026-11-03T12:34:56.789Z;msgid=push-concurrent-one :mel!m@example.test PRIVMSG #one :first concurrent push",
    "@time=2026-11-03T12:34:56.790Z;msgid=push-concurrent-two :sam!s@example.test PRIVMSG #two :second concurrent push",
  ]);

  await deliverPushes(context, page, envelopes);

  await expect
    .poll(async () =>
      (await notifications(page))?.toSorted((left, right) =>
        left.tag.localeCompare(right.tag),
      ),
    )
    .toEqual([
      {
        title: "mel in #one",
        body: "first concurrent push",
        tag: "Lounge/#one chatter",
        route: "/Lounge/one",
      },
      {
        title: "sam in #two",
        body: "second concurrent push",
        tag: "Lounge/#two chatter",
        route: "/Lounge/two",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(2);
});

test("leaves legacy route migration to the unlocked page", async ({
  context,
  page,
}) => {
  test.skip(
    process.env.WEBLOUNGE_E2E_DEV === "1",
    "the service worker is intentionally disabled in development",
  );
  await page.route("**/push-upgrade", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("/push-upgrade");
  const envelope = await seedRouteAndEncrypt(
    page,
    "@time=2026-11-03T12:34:56.789Z;msgid=push-upgrade :mel!m@example.test PRIVMSG #lounge :hello after upgrade",
    { networkLabel: "Lounge", nickname: "weblounge" },
    3,
    true,
  );
  await context.grantPermissions(["notifications"], {
    origin: new URL(page.url()).origin,
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/service-worker.js", {
      scope: "/",
    });
    await navigator.serviceWorker.ready;
  });

  await deliverPush(context, page, envelope);

  await expect
    .poll(() => notifications(page))
    .toEqual([{ title: "New message", body: "", tag: "", route: "/" }]);
});

test("silently applies every delivered MARKREAD and maintenance PING", async ({
  context,
  page,
}) => {
  const pushErrors = capturePushErrors(context);
  await prepareServiceWorker(context, page);
  await deliverStablePushBatch(
    [
      "@time=2026-11-03T12:34:56.789Z;msgid=push-read-one :mel!m@example.test PRIVMSG #lounge :first unread push",
      "@time=2026-11-03T12:34:56.789Z;msgid=push-read-two :mel!m@example.test PRIVMSG #lounge :second unread push",
    ],
    (lines) => seedRouteAndEncryptMany(page, lines),
    (envelope) => deliverPush(context, page, envelope),
  );
  await expect
    .poll(async () => ({
      notificationCount: (await notifications(page))?.length,
      pushErrors,
    }))
    .toEqual({ notificationCount: 1, pushErrors: [] });
  await expect.poll(() => storedAppBadge(page)).toBe(2);

  const markread = await seedRouteAndEncrypt(
    page,
    ":irc.example.test MARKREAD #lounge timestamp=2026-11-03T12:34:56.789Z",
  );
  await deliverPush(context, page, markread);

  await expect.poll(() => notifications(page)).toEqual([]);
  await expect.poll(() => storedAppBadge(page)).toBe(0);

  await seedReadNotification(page);
  await expect.poll(() => notifications(page)).toHaveLength(1);
  const ping = await seedRouteAndEncrypt(page, "PING :maintenance");
  await deliverPush(context, page, ping);
  await expect.poll(() => notifications(page)).toEqual([]);
  await expect.poll(() => storedAppBadge(page)).toBe(0);

  const visible = await seedRouteAndEncrypt(
    page,
    "@time=2026-11-03T12:34:56.789Z;msgid=push-after-controls :mel!m@example.test PRIVMSG #lounge :visible after controls",
  );
  await deliverPush(context, page, visible);
  await expect
    .poll(() => notifications(page))
    .toEqual([
      {
        title: "mel in #lounge",
        body: "visible after controls",
        tag: "Lounge/#lounge chatter",
        route: "/Lounge/lounge",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(1);
});

test("removes a deadline fallback after a slow MARKREAD", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const markread = await seedRouteAndEncrypt(
    page,
    ":irc.example.test MARKREAD #lounge timestamp=2026-11-03T12:34:56.789Z",
  );

  await deliverPush(context, page, markread, async (release) => {
    await expect
      .poll(() => notifications(page), { intervals: [50] })
      .toEqual([
        {
          title: "New message",
          body: "Lounge",
          tag: expect.stringMatching(/^weblounge-fallback\//),
          route: "/",
        },
      ]);
    await release();
  });

  await expect.poll(() => notifications(page)).toEqual([]);
});

test("MARKREAD silently closes a direct-message notification", async ({
  browserName,
  context,
  page,
}) => {
  const notificationScope =
    browserName === "firefox"
      ? await preparePushEventHarness(context, page)
      : await prepareServiceWorker(context, page).then(() => "/");
  const [message, markread] = await seedRouteAndEncryptMany(page, [
    "@time=2026-11-04T19:24:32.000Z;msgid=push-direct-read :mel!m@example.test PRIVMSG weblounge :direct message to close",
    ":irc.example.test MARKREAD mel timestamp=2026-11-04T19:24:32.000Z",
  ]);
  if (message === undefined || markread === undefined) {
    throw new Error("push envelopes were not created");
  }

  await deliverBrowserPush(
    browserName,
    context,
    page,
    notificationScope,
    message,
  );
  await expect
    .poll(() => notifications(page, notificationScope))
    .toEqual([
      {
        title: "mel",
        body: "direct message to close",
        tag: "Lounge/mel",
        route: "/Lounge/@mel",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(1);

  await deliverBrowserPush(
    browserName,
    context,
    page,
    notificationScope,
    markread,
  );

  await expect.poll(() => notifications(page, notificationScope)).toEqual([]);
  await expect.poll(() => storedAppBadge(page)).toBe(0);
});

for (const clientState of ["open", "discarded", "closed"] as const) {
  test(`routes a tapped DM when the app client is ${clientState}`, async ({
    browserName,
    context,
    page,
  }) => {
    await installNotificationTapEngine(context);
    const scope = await preparePushEventHarness(context, page);
    const envelope = await seedRouteAndEncrypt(
      page,
      `@account=louro;time=2026-11-05T12:34:56.789Z;msgid=tap-${clientState} :louro!l@example.test PRIVMSG weblounge :tap ${clientState}`,
    );
    await deliverBrowserPush(browserName, context, page, scope, envelope);
    await expect
      .poll(() => notifications(page, scope))
      .toEqual([
        expect.objectContaining({
          title: "louro",
          route: "/Lounge/@louro",
        }),
      ]);

    if (clientState === "open") {
      await clickHarnessNotification(page, scope, clientState);
      await expect(page.getByRole("heading", { name: "louro" })).toBeVisible();
      return;
    }
    if (clientState === "discarded") {
      await clickHarnessNotification(page, scope, clientState);
      await page.reload();
      await expect(page.getByRole("heading", { name: "louro" })).toBeVisible();
      return;
    }
    const click = await clickHarnessNotification(page, scope, clientState);
    expect(click.openedRoute).toBe("/Lounge/@louro");
    await page.close();
    const opened = await context.newPage();
    await opened.goto("/");
    await expect(opened.getByRole("heading", { name: "louro" })).toBeVisible();
  });
}

test("does not tidy a notification newer than its read marker", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const [message, ping] = await seedRouteAndEncryptMany(page, [
    "@time=2026-11-04T19:24:34.000Z;msgid=push-after-read-marker :mel!m@example.test PRIVMSG #lounge :newer than the read marker",
    "PING :cleanup-after-new-message",
  ]);
  if (message === undefined || ping === undefined) {
    throw new Error("push envelopes were not created");
  }
  await seedReadMarker(
    page,
    "Lounge/#lounge",
    Date.parse("2026-11-04T19:24:33.000Z"),
  );

  await deliverPush(context, page, message);
  await expect.poll(() => notifications(page)).toHaveLength(1);
  await expect.poll(() => storedAppBadge(page)).toBe(1);

  await deliverPush(context, page, ping);

  await expect
    .poll(() => notifications(page))
    .toEqual([
      {
        title: "mel in #lounge",
        body: "newer than the read marker",
        tag: "Lounge/#lounge chatter",
        route: "/Lounge/lounge",
      },
    ]);
  await expect.poll(() => storedAppBadge(page)).toBe(1);
});

test("shows one generic notification when decryption fails", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const envelope = await seedRouteAndEncrypt(
    page,
    "@time=2026-11-03T12:34:56.789Z;msgid=push-bad :mel!m@example.test PRIVMSG weblounge :secret",
  );
  const parsed = JSON.parse(envelope) as {
    notification: { data: { c: string } };
  };
  const ciphertext = parsed.notification.data.c;
  parsed.notification.data.c = `${ciphertext.startsWith("A") ? "B" : "A"}${ciphertext.slice(1)}`;

  await deliverPush(context, page, JSON.stringify(parsed));

  await expect
    .poll(() => notifications(page))
    .toEqual([{ title: "New message", body: "Lounge", tag: "", route: "/" }]);
  await expect.poll(() => routeNeedsReregistration(page)).toBe(true);
});

test("counts one generic notification when its route record is absent", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const envelope = JSON.parse(
    await seedRouteAndEncrypt(
      page,
      "@time=2026-11-03T12:34:56.789Z;msgid=push-missing-route :mel!m@example.test PRIVMSG #lounge :still visible",
    ),
  ) as { notification: { data: { r: string } } };
  envelope.notification.data.r = "missing-route";

  await deliverPush(context, page, JSON.stringify(envelope));

  await expect
    .poll(() => notifications(page))
    .toEqual([{ title: "New message", body: "", tag: "", route: "/" }]);
  await expect.poll(() => storedAppBadge(page)).toBe(1);
});

test("retries the fallback while the push event keeps the worker alive", async ({
  browserName,
  context,
  page,
}) => {
  const scope = await preparePushEventHarness(context, page);

  await deliverBrowserPush(browserName, context, page, scope, "{}", 1);

  await expect
    .poll(() => notifications(page, scope))
    .toEqual([{ title: "New message", body: "", tag: "", route: "/" }]);
});

test("anchors queued generic notifications to their receipt deadline", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const envelope = await seedRouteAndEncrypt(
    page,
    "@time=2026-11-03T12:34:56.789Z;msgid=push-blocked :mel!m@example.test PRIVMSG #lounge :still visible",
    { networkLabel: "Lounge", nickname: "weblounge" },
  );
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("weblounge-push-v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    Reflect.set(globalThis, "blockedPushDatabase", database);
    const transaction = database.transaction("routes", "readwrite");
    Reflect.set(globalThis, "blockedPushTransaction", transaction);
    const store = transaction.objectStore("routes");
    await new Promise<void>((resolve, reject) => {
      let acquired = false;
      const holdLock = () => {
        const request = store.get("__push-test-lock__");
        request.onsuccess = () => {
          holdLock();
          if (!acquired) {
            acquired = true;
            resolve();
          }
        };
        request.onerror = () => reject(request.error);
      };
      holdLock();
    });
  });

  const startedAt = await page.evaluate(() => Date.now());
  try {
    await deliverPushes(context, page, [envelope, envelope]);
  } finally {
    await page.evaluate(() => {
      const transaction = Reflect.get(globalThis, "blockedPushTransaction");
      if (transaction instanceof IDBTransaction) transaction.abort();
      const database = Reflect.get(globalThis, "blockedPushDatabase");
      if (database instanceof IDBDatabase) database.close();
    });
  }
  // Chromium drops a notification whose getNotifications() call overlaps its
  // showNotification(), so the shown list is read once both deliveries settle.
  // The worker leaves `timestamp` unset, so it records when each was shown.
  const fallback = {
    title: "New message",
    body: "",
    tag: expect.stringMatching(/^weblounge-fallback\//),
    route: "/",
  };
  const shown = await notifications(page);
  expect(shown).toEqual([fallback, fallback]);
  expect(new Set(shown?.map(({ tag }) => tag)).size).toBe(2);
  for (const shownAt of await notificationTimestamps(page)) {
    expect(shownAt).toBeGreaterThanOrEqual(startedAt);
    expect(shownAt - startedAt).toBeLessThan(2_500);
  }
});

test("shows one generic notification without replacing keys when parsing fails", async ({
  context,
  page,
}) => {
  await prepareServiceWorker(context, page);
  const envelope = await seedRouteAndEncrypt(page, "this is not an IRC line");

  await deliverPush(context, page, envelope);

  await expect
    .poll(() => notifications(page))
    .toEqual([{ title: "New message", body: "Lounge", tag: "", route: "/" }]);
  expect(await routeNeedsReregistration(page)).toBe(false);
});

test("shows a cold pushed notice before IRC and deduplicates its history copy", async ({
  context,
  page,
  irc,
}) => {
  test.skip(
    process.env.WEBLOUNGE_E2E_ERGO !== "1",
    "requires the flake's local Ergo fixture",
  );
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "SharedWorker", {
      configurable: true,
      value: undefined,
    });
  });
  await prepareServiceWorker(context, page);
  const bot = await irc.peer("push-notice");
  const text = `pushed notice before history ${irc.id}`;
  const line = await bot.noticeConfirmed(irc.channel, text);
  const envelope = await seedRouteAndEncrypt(page, line, {
    networkLabel: "Local Ergo",
    nickname: irc.account,
  });
  await deliverPush(context, page, envelope);
  await expect.poll(() => notifications(page)).toHaveLength(1);
  await replaceWithConversationNotification(page, `Local Ergo/${irc.channel}`);

  await page.close();
  await context.setOffline(true);
  const coldPage = await context.newPage();
  await coldPage.goto(
    irc.url({ path: `/Local%20Ergo/${irc.channel.slice(1)}` }),
  );

  const notice = coldPage.locator(
    `[data-message-row][data-message-text="${text}"]`,
  );
  await expect(notice).toHaveAttribute("data-irc-notice", "true");
  await expect(notice.getByRole("img", { name: "Notice" })).toBeVisible();
  const sender = notice.getByText(bot.nickname, { exact: true });
  await expect(sender).toBeVisible();
  await expect(sender).toHaveCSS("font-weight", "650");
  await expect(notice.getByText(text, { exact: true })).toHaveCSS(
    "font-style",
    "normal",
  );
  await expect.poll(() => notifications(coldPage)).toEqual([]);
  await expect(coldPage.locator('[data-network-state="online"]')).toHaveCount(
    0,
  );

  await context.setOffline(false);
  await expect(coldPage.locator('[data-network-state="online"]')).toHaveCount(
    1,
  );
  const marker = `history settled ${Date.now()}`;
  bot.privmsg(irc.channel, marker);
  await expect(coldPage.getByText(marker, { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(1);
});

test("files a pushed DM under its sender when the route kept an older nick", async ({
  context,
  page,
  irc,
}) => {
  test.skip(
    process.env.WEBLOUNGE_E2E_ERGO !== "1",
    "requires the flake's local Ergo fixture",
  );
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "SharedWorker", {
      configurable: true,
      value: undefined,
    });
  });
  await prepareServiceWorker(context, page);
  await irc.self();
  const peer = await irc.peer("push-stale-nick");
  const text = `pushed to my current nick ${irc.id}`;
  const line = await peer.privmsgConfirmed(irc.account, text);
  const envelope = await seedRouteAndEncrypt(page, line, {
    networkLabel: "Local Ergo",
    nickname: `${irc.account}_old`,
  });
  await deliverPush(context, page, envelope);
  await expect
    .poll(() => notifications(page))
    .toEqual([
      {
        title: peer.nickname,
        body: text,
        tag: `Local Ergo/${peer.nickname.toLowerCase()}`,
        route: `/Local%20Ergo/@${peer.nickname}`,
      },
    ]);

  await page.close();
  await context.setOffline(true);
  const coldPage = await context.newPage();
  await coldPage.goto(irc.url({ path: `/Local%20Ergo/@${peer.nickname}` }));

  await expect(
    coldPage.locator("[data-message-row]", { hasText: text }),
  ).toBeVisible();
  await expect(sidebarRow(coldPage, peer.nickname)).toBeVisible();
  await expect(sidebarRow(coldPage, irc.account)).toHaveCount(0);
});

test("reconciles a restored pushed direct message with history", async ({
  context,
  page,
  irc,
}) => {
  test.skip(
    process.env.WEBLOUNGE_E2E_ERGO !== "1",
    "requires the flake's local Ergo fixture",
  );
  let blockIrc = false;
  let releaseBlockedIrc: (() => Promise<void>) | undefined;
  await context.routeWebSocket("**/socket", async (socket) => {
    if (blockIrc) {
      releaseBlockedIrc = () =>
        socket.close({
          code: 1001,
          reason: "closed-app push fixture complete",
        });
      return;
    }
    socket.connectToServer();
  });
  await context.addInitScript(() => {
    Object.defineProperty(globalThis, "SharedWorker", {
      configurable: true,
      value: undefined,
    });
  });
  await prepareServiceWorker(context, page);
  const appAccount = irc.account;
  const appPassword = irc.password;
  const bot = await irc.peer("push-bot");
  const botNickname = bot.nickname;
  const text = `pushed direct before history ${botNickname}`;
  const earlier = `direct history before the push ${botNickname}`;
  await page.goto(irc.url());
  await expect(page.locator('[data-network-state="online"]')).toHaveCount(1);
  await expect.poll(() => snapshotRow(page, irc.channel)).toBeDefined();
  await waitForServiceWorkerControl(page);
  const departed = bot.waitForNickDeparture(appAccount);
  await page.close();
  await departed;
  await setTestAccountAlwaysOn(appAccount, appPassword, true);
  await bot.privmsgConfirmed(appAccount, earlier);
  blockIrc = true;
  const deliveryPage = await context.newPage();
  await deliveryPage.goto("/config.json");
  await expect
    .poll(() => pushDeliveryPageState(deliveryPage))
    .toEqual({ controller: "activated", online: true });
  await context.setOffline(true);
  await expect
    .poll(() => pushDeliveryPageState(deliveryPage))
    .toEqual({ controller: "activated", online: false });
  const echoed = await bot.privmsgConfirmed(appAccount, text);
  const line = echoed.replace(/^@/u, `@account=${botNickname};`);
  const envelope = await seedRouteAndEncrypt(deliveryPage, line, {
    networkLabel: "Local Ergo",
    nickname: appAccount,
  });
  await deliverPush(context, deliveryPage, envelope);
  await expect
    .poll(() => notifications(deliveryPage))
    .toEqual([
      {
        title: botNickname,
        body: text,
        tag: `Local Ergo/${botNickname}`,
        route: `/Local%20Ergo/@${botNickname}`,
      },
    ]);
  await deliveryPage.close();
  const coldPage = await context.newPage();
  let documentRequests = 0;
  coldPage.on("request", (request) => {
    if (
      request.isNavigationRequest() &&
      request.frame() === coldPage.mainFrame()
    ) {
      documentRequests += 1;
    }
  });
  await coldPage.goto(irc.url());

  const directBuffer = coldPage
    .locator("[data-buffer-id]")
    .filter({ hasText: botNickname });
  await expect(directBuffer).toHaveAttribute("data-unread", "1");
  await directBuffer.click();
  const row = coldPage.locator("[data-message-row]", { hasText: text });
  await expect(row).toBeVisible();
  await expect(row).not.toHaveAttribute("data-unverified-sender", "true");
  await expect(directBuffer).toHaveAttribute("data-unread", "0");
  await expect(coldPage.locator("[data-direct-identity-banner]")).toHaveCount(
    0,
  );
  await expect(coldPage.locator('[data-network-state="online"]')).toHaveCount(
    0,
  );

  blockIrc = false;
  await context.setOffline(false);
  await releaseBlockedIrc?.();
  releaseBlockedIrc = undefined;
  await expect(coldPage.locator('[data-network-state="online"]')).toHaveCount(
    1,
  );
  const marker = `direct history settled ${Date.now()}`;
  await bot.privmsgConfirmed(appAccount, marker);
  await expect(coldPage.getByText(marker, { exact: true })).toBeVisible();
  await expect(
    coldPage.locator("[data-message-row]", { hasText: earlier }),
  ).toBeVisible();
  expect(documentRequests).toBe(1);
  await expect(row).toHaveCount(1);
  // The plaintext fixture turns the provisional row into an unverified authoritative row.
  await expect(row).toHaveAttribute("data-unverified-sender", "true");
});

function sidebarRow(page: Page, title: string) {
  return page.getByRole("button", {
    name: new RegExp(`^${escapeRegex(title)}(?:,|$)`, "u"),
  });
}

async function notificationTimestamps(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const shown = (await registration?.getNotifications()) ?? [];
    return shown.map((notification) => notification.timestamp);
  });
}

async function notifications(page: Page, scope = "/") {
  return page.evaluate(async (registrationScope) => {
    if (registrationScope !== "/") {
      const snapshots: unknown = Reflect.get(
        globalThis,
        "pushHarnessNotifications",
      );
      if (!Array.isArray(snapshots)) return [];
      return snapshots.map((snapshot) => {
        if (typeof snapshot !== "object" || snapshot === null) {
          throw new Error("invalid push harness notification");
        }
        const data = "data" in snapshot ? snapshot.data : undefined;
        return {
          title: "title" in snapshot ? String(snapshot.title) : "",
          body: "body" in snapshot ? String(snapshot.body) : "",
          tag: "tag" in snapshot ? String(snapshot.tag) : "",
          route:
            typeof data === "object" && data !== null && "route" in data
              ? String(data.route)
              : "",
        };
      });
    }
    const registration =
      await navigator.serviceWorker.getRegistration(registrationScope);
    return (await registration?.getNotifications())?.map((notification) => ({
      title: notification.title,
      body: notification.body,
      tag: notification.tag,
      route:
        typeof notification.data === "object" &&
        notification.data !== null &&
        "route" in notification.data
          ? String(notification.data.route)
          : "",
    }));
  }, scope);
}

/** Each shown notification's stacking: its tag, body and whether it was asked to alert. */
async function notificationAlerts(page: Page, scope: string) {
  const shown = await page.evaluate(async (registrationScope) => {
    const snapshots: unknown =
      registrationScope === "/"
        ? (
            await (
              await navigator.serviceWorker.getRegistration(registrationScope)
            )?.getNotifications()
          )?.map(({ tag, body, silent, renotify }) => ({
            tag,
            body,
            silent,
            renotify,
          }))
        : Reflect.get(globalThis, "pushHarnessNotifications");
    return Array.isArray(snapshots) ? snapshots : [];
  }, scope);
  return shown
    .map((notification: Record<string, unknown>) => ({
      tag: String(notification.tag),
      body: String(notification.body),
      silent: notification.silent === true,
      renotify: notification.renotify === true,
    }))
    .toSorted((left, right) => left.tag.localeCompare(right.tag));
}

async function pushDeliveryPageState(page: Page): Promise<{
  readonly controller: string | null;
  readonly online: boolean;
}> {
  return page.evaluate(() => ({
    controller: navigator.serviceWorker.controller?.state ?? null,
    online: navigator.onLine,
  }));
}

async function setTestAccountAlwaysOn(
  account: string,
  password: string,
  enabled: boolean,
): Promise<void> {
  const client = await IrcClient.connectWithoutJoin(account, account, password);
  try {
    await client.setAlwaysOn(enabled);
  } finally {
    client.close();
    await client.waitForDisconnect();
  }
}

async function preparePushEventHarness(
  context: BrowserContext,
  page: Page,
): Promise<string> {
  test.skip(
    process.env.WEBLOUNGE_E2E_DEV === "1",
    "the push event harness is emitted only in production test builds",
  );
  await context.grantPermissions(["notifications"]);
  await page.goto("/");
  await page.evaluate(async (scope) => {
    await navigator.serviceWorker.register("/e2e/push-event-worker.js", {
      scope,
    });
  }, pushHarnessScope);
  await expect
    .poll(() =>
      page.evaluate(async (scope) => {
        const registration =
          await navigator.serviceWorker.getRegistration(scope);
        return registration?.active?.state ?? null;
      }, pushHarnessScope),
    )
    .toBe("activated");
  return pushHarnessScope;
}

async function clickHarnessNotification(
  page: Page,
  scope: string,
  clientState: "open" | "discarded" | "closed",
): Promise<{ readonly openedRoute?: string }> {
  return page.evaluate(
    async ({ clientState, registrationScope }) => {
      const registration =
        await navigator.serviceWorker.getRegistration(registrationScope);
      if (registration?.active === null || registration?.active === undefined) {
        throw new Error("push event harness is unavailable");
      }
      const id = crypto.randomUUID();
      return new Promise<{ readonly openedRoute?: string }>(
        (resolve, reject) => {
          const onMessage = (event: MessageEvent<unknown>) => {
            const message = event.data;
            if (
              typeof message !== "object" ||
              message === null ||
              !("id" in message) ||
              message.id !== id ||
              !("type" in message)
            ) {
              return;
            }
            navigator.serviceWorker.removeEventListener("message", onMessage);
            if (message.type === "notification_clicked") {
              resolve({
                ...("openedRoute" in message &&
                typeof message.openedRoute === "string"
                  ? { openedRoute: message.openedRoute }
                  : {}),
              });
            } else if (
              message.type === "notification_click_failed" &&
              "error" in message
            ) {
              reject(new Error(String(message.error)));
            }
          };
          navigator.serviceWorker.addEventListener("message", onMessage);
          registration.active.postMessage({
            type: "click_notification",
            id,
            clientState,
          });
        },
      );
    },
    { clientState, registrationScope: scope },
  );
}

async function installNotificationTapEngine(
  context: BrowserContext,
): Promise<void> {
  await context.addInitScript(() => {
    const buffers = (withDirect: boolean) => [
      {
        id: 2,
        network_id: 1,
        sync_state: "synced",
        kind: "channel",
        title: "#home",
        draft_key: "test:#home",
        topic: null,
        unread: 0,
        mentions: 0,
      },
      ...(withDirect
        ? [
            {
              id: 3,
              network_id: 1,
              sync_state: "synced",
              kind: "direct",
              title: "louro",
              draft_key: "test:louro",
              topic: null,
              unread: 1,
              mentions: 1,
              notifying: 1,
              tab_count: 1,
            },
          ]
        : []),
    ];
    class NotificationTapPort extends EventTarget {
      postMessage(message: unknown): void {
        if (!isRecord(message)) return;
        if (message.type === "hello") {
          this.emit({
            type: "ready",
            engine_instance: "notification-tap-engine",
            revision: 0,
          });
          return;
        }
        const payload = message.payload;
        if (!isRecord(payload) || typeof payload.id !== "string") return;
        const request = payload.request;
        if (isRecord(request) && request.type === "diagnostic") {
          this.emit({
            type: "diagnostic",
            command_id: payload.id,
            message: "wasm worker round trip complete",
          });
          this.emit({
            type: "network_state_changed",
            network: {
              id: 1,
              label: "Lounge",
              nickname: "weblounge",
              state: "online",
            },
          });
          this.emit({
            type: "buffers_changed",
            network_id: 1,
            buffers: buffers(false).map((buffer) => ({
              ...buffer,
              preview: "cached message",
            })),
          });
        }
        if (isRecord(request) && request.type === "load_pushed_messages") {
          this.emit({
            type: "buffers_changed",
            network_id: 1,
            buffers: buffers(true),
          });
        }
        this.emit({ type: "command_result", id: payload.id });
      }

      start(): void {}
      close(): void {}

      private emit(data: unknown): void {
        this.dispatchEvent(new MessageEvent("message", { data }));
      }
    }
    Object.defineProperty(globalThis, "SharedWorker", {
      configurable: true,
      value: class {
        readonly port = new NotificationTapPort();
      },
    });

    function isRecord(value: unknown): value is Record<string, unknown> {
      return typeof value === "object" && value !== null;
    }
  });
}

async function deliverBrowserPush(
  browserName: string,
  context: BrowserContext,
  page: Page,
  scope: string,
  data: string,
  presentationFailures = 0,
  tagReplacement = true,
): Promise<void> {
  if (browserName === "chromium" && scope === "/") {
    await deliverPush(context, page, data);
    return;
  }
  await page.evaluate(
    async ({
      payload,
      presentationFailures,
      registrationScope,
      tagReplacement,
    }) => {
      const registration =
        await navigator.serviceWorker.getRegistration(registrationScope);
      if (registration?.active === null || registration?.active === undefined) {
        throw new Error("push event harness is unavailable");
      }
      const id = crypto.randomUUID();
      await new Promise<void>((resolve, reject) => {
        const onMessage = (event: MessageEvent<unknown>) => {
          const message = event.data;
          if (
            typeof message !== "object" ||
            message === null ||
            !("id" in message) ||
            message.id !== id ||
            !("type" in message)
          ) {
            return;
          }
          navigator.serviceWorker.removeEventListener("message", onMessage);
          if (message.type === "push_dispatched") {
            if ("notifications" in message) {
              Reflect.set(
                globalThis,
                "pushHarnessNotifications",
                message.notifications,
              );
            }
            resolve();
          } else if (
            message.type === "push_dispatch_failed" &&
            "error" in message
          ) {
            reject(new Error(String(message.error)));
          }
        };
        navigator.serviceWorker.addEventListener("message", onMessage);
        registration.active.postMessage({
          type: "deliver_push",
          id,
          payload,
          presentationFailures,
          tagReplacement,
        });
      });
    },
    {
      payload: data,
      presentationFailures,
      registrationScope: scope,
      tagReplacement,
    },
  );
}

async function routeNeedsReregistration(page: Page): Promise<boolean> {
  return page.evaluate(async (seededRouteId) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("weblounge-push-v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction("routes", "readonly");
    const route = await new Promise<unknown>((resolve, reject) => {
      const request = transaction
        .objectStore("routes")
        .index("route-id")
        .get(seededRouteId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return (
      typeof route === "object" &&
      route !== null &&
      "needsReregistration" in route &&
      route.needsReregistration === true
    );
  }, routeId);
}

async function storedAppBadge(page: Page): Promise<number | undefined> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("weblounge-push-v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction("state", "readonly");
    const count = await new Promise<unknown>((resolve, reject) => {
      const request = transaction.objectStore("state").get("app-badge");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return typeof count === "number" ? count : undefined;
  });
}

async function seedReadNotification(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification("already read", {
      tag: "Lounge/#stale",
      data: {
        conversationTag: "Lounge/#stale",
        messageId: "already-read",
        messageTime: "2026-11-03T12:34:56.789Z",
      },
    });
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("weblounge-push-v2");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction("state", "readwrite");
    transaction.objectStore("state").put(
      {
        schema: 2,
        conversations: [
          {
            tag: "Lounge/#stale",
            count: 0,
            read_at_ms: Date.parse("2026-11-03T12:34:56.789Z"),
          },
        ],
        untagged: 0,
      },
      "notification-counts",
    );
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
  });
}

async function seedReadMarker(
  page: Page,
  tag: string,
  readAtMs: number,
): Promise<void> {
  await page.evaluate(
    async ({ conversationTag, marker }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("weblounge-push-v2");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction("state", "readwrite");
      transaction.objectStore("state").put(
        {
          schema: 2,
          conversations: [
            { tag: conversationTag, count: 0, read_at_ms: marker },
          ],
          untagged: 0,
        },
        "notification-counts",
      );
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      database.close();
    },
    { conversationTag: tag, marker: readAtMs },
  );
}

async function replaceWithConversationNotification(
  page: Page,
  tag: string,
): Promise<void> {
  await page.evaluate(async (conversationTag) => {
    const registration = await navigator.serviceWorker.ready;
    const notifications = await registration.getNotifications();
    const data = notifications.at(0)?.data;
    // showNotification replaces the same-tag notification; closing it first
    // lets Chromium apply the asynchronous close to the replacement.
    for (const notification of notifications) {
      if (notification.tag !== conversationTag) notification.close();
    }
    await registration.showNotification("conversation notification", {
      data,
      tag: conversationTag,
    });
  }, tag);
  await expect
    .poll(() => notifications(page))
    .toEqual([
      expect.objectContaining({
        title: "conversation notification",
        body: "",
        tag,
      }),
    ]);
}

async function seedRouteAndEncrypt(
  page: Page,
  line: string,
  routeContext: {
    readonly networkLabel: string;
    readonly nickname: string;
  } = { networkLabel: "Lounge", nickname: "weblounge" },
  databaseVersion: 3 | 4 = 4,
  seedRetiringDuplicate = false,
): Promise<string> {
  const [envelope] = await seedRouteAndEncryptMany(
    page,
    [line],
    routeContext,
    databaseVersion,
    seedRetiringDuplicate,
  );
  if (envelope === undefined) throw new Error("push envelope was not created");
  return envelope;
}

async function seedRouteAndEncryptMany(
  page: Page,
  lines: readonly string[],
  routeContext: {
    readonly networkLabel: string;
    readonly nickname: string;
  } = { networkLabel: "Lounge", nickname: "weblounge" },
  databaseVersion: 3 | 4 = 4,
  seedRetiringDuplicate = false,
): Promise<readonly string[]> {
  return page.evaluate(
    async ({
      plaintexts,
      route,
      seededRouteId,
      seededDatabaseVersion,
      includeRetiringDuplicate,
    }) => {
      const encode = (bytes: ArrayBuffer | ArrayBufferView): string => {
        const view = ArrayBuffer.isView(bytes)
          ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
          : new Uint8Array(bytes);
        let binary = "";
        for (const byte of view) binary += String.fromCharCode(byte);
        return btoa(binary)
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replace(/=+$/u, "");
      };
      const concatenate = (...parts: Uint8Array[]): Uint8Array => {
        const output = new Uint8Array(
          parts.reduce((length, part) => length + part.byteLength, 0),
        );
        let offset = 0;
        for (const part of parts) {
          output.set(part, offset);
          offset += part.byteLength;
        }
        return output;
      };
      const hkdf = async (
        input: BufferSource,
        salt: BufferSource,
        info: BufferSource,
        length: number,
      ): Promise<ArrayBuffer> => {
        const key = await crypto.subtle.importKey("raw", input, "HKDF", false, [
          "deriveBits",
        ]);
        return crypto.subtle.deriveBits(
          { name: "HKDF", hash: "SHA-256", salt, info },
          key,
          length,
        );
      };
      const routePair = (await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveBits"],
      )) as CryptoKeyPair;
      const routePublic = new Uint8Array(
        await crypto.subtle.exportKey("raw", routePair.publicKey),
      );
      const routePrivate = new Uint8Array(
        await crypto.subtle.exportKey("pkcs8", routePair.privateKey),
      );
      const authentication = crypto.getRandomValues(new Uint8Array(16));
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const currentDatabase = seededDatabaseVersion === 4;
        const request = indexedDB.open(
          currentDatabase ? "weblounge-push-v2" : "weblounge-push",
          currentDatabase ? 1 : seededDatabaseVersion,
        );
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains("routes")) {
            const store = request.result.createObjectStore("routes", {
              keyPath: currentDatabase ? "vapid" : "routeId",
            });
            if (currentDatabase) {
              store.createIndex("route-id", "routeId", { unique: true });
            }
          }
          if (!request.result.objectStoreNames.contains("state")) {
            request.result.createObjectStore("state");
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction("routes", "readwrite");
        if (includeRetiringDuplicate) {
          transaction.objectStore("routes").put({
            networkId: 0,
            networkLabel: route.networkLabel,
            nickname: route.nickname,
            vapid: "test-home",
            routeId: "a-retiring-route",
            endpoint: "https://push.example.test/v1/r/a-retiring-route",
            p256dh: "AQID",
            auth: "BAUG",
            privateKeyPkcs8: routePrivate,
            retiring: true,
          });
        }
        transaction.objectStore("routes").put({
          networkId: 1,
          networkLabel: route.networkLabel,
          nickname: route.nickname,
          vapid: "test-home",
          routeId: seededRouteId,
          endpoint: `https://push.example.test/v1/r/${seededRouteId}`,
          p256dh: encode(routePublic),
          auth: encode(authentication),
          privateKeyPkcs8: routePrivate,
        });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      database.close();

      const senderPair = (await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveBits"],
      )) as CryptoKeyPair;
      const senderPublic = new Uint8Array(
        await crypto.subtle.exportKey("raw", senderPair.publicKey),
      );
      const importedRoutePublic = await crypto.subtle.importKey(
        "raw",
        routePublic,
        { name: "ECDH", namedCurve: "P-256" },
        false,
        [],
      );
      const shared = await crypto.subtle.deriveBits(
        { name: "ECDH", public: importedRoutePublic },
        senderPair.privateKey,
        256,
      );
      const encoder = new TextEncoder();
      const inputKeyMaterial = await hkdf(
        shared,
        authentication,
        concatenate(
          encoder.encode("WebPush: info\0"),
          routePublic,
          senderPublic,
        ),
        256,
      );
      return Promise.all(
        plaintexts.map(async (plaintext) => {
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const contentKey = await hkdf(
            inputKeyMaterial,
            salt,
            encoder.encode("Content-Encoding: aes128gcm\0"),
            128,
          );
          const nonce = await hkdf(
            inputKeyMaterial,
            salt,
            encoder.encode("Content-Encoding: nonce\0"),
            96,
          );
          const key = await crypto.subtle.importKey(
            "raw",
            contentKey,
            "AES-GCM",
            false,
            ["encrypt"],
          );
          const record = concatenate(
            encoder.encode(plaintext),
            Uint8Array.of(2),
          );
          const ciphertext = new Uint8Array(
            await crypto.subtle.encrypt(
              { name: "AES-GCM", iv: nonce, tagLength: 128 },
              key,
              record,
            ),
          );
          const recordSize = new Uint8Array(4);
          new DataView(recordSize.buffer).setUint32(0, 4_096);
          const encrypted = concatenate(
            salt,
            recordSize,
            Uint8Array.of(senderPublic.byteLength),
            senderPublic,
            ciphertext,
          );
          return JSON.stringify({
            web_push: 8030,
            mutable: true,
            notification: {
              title: "New message",
              navigate: "/",
              data: { r: seededRouteId, c: encode(encrypted) },
            },
          });
        }),
      );
    },
    {
      plaintexts: lines,
      route: routeContext,
      seededRouteId: routeId,
      seededDatabaseVersion: databaseVersion,
      includeRetiringDuplicate: seedRetiringDuplicate,
    },
  );
}

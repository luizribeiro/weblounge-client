import { expect, type Locator, type Page } from "@playwright/test";
import type { NotifyChange } from "../src/engine/generated/NotifyChange";
import type { NotifyConversation } from "../src/engine/generated/NotifyConversation";
import type { IrcTestAccount } from "./irc-fixture";
import { expectSettled } from "./settled";
import { sendEngineRequest } from "./tracked-engine-worker";

type ConversationKind = "mute" | "conversation_level";
type ConversationChange = {
  [K in ConversationKind]: Omit<
    Extract<NotifyChange, { kind: K }>,
    "conversation"
  >;
}[ConversationKind];

/** The conversations the exceptions name besides the fixture's own channel. */
export interface NotifyConversations {
  readonly ops: string;
  readonly bender: string;
}

/**
 * Tracks the page's engine port and the rules it last published. Each load
 * gets its own SharedWorker, so a reload starts a new engine that must read
 * the rules back from storage.
 */
export async function trackNotifyEngine(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const track = (port: Worker | MessagePort) => {
      Reflect.set(globalThis, "trackedEnginePort", port);
      port.addEventListener("message", (event: Event) => {
        if (!(event instanceof MessageEvent)) return;
        const data: unknown = event.data;
        if (typeof data !== "object" || data === null) return;
        if (Reflect.get(data, "type") !== "notify_rules_changed") return;
        Reflect.set(
          globalThis,
          "trackedNotifyNetwork",
          Reflect.get(data, "network_id"),
        );
      });
    };
    if (typeof SharedWorker === "function") {
      const NativeSharedWorker = SharedWorker;
      class TrackedSharedWorker extends NativeSharedWorker {
        constructor(url: string | URL, options?: string | WorkerOptions) {
          const name = `notify-engine-${crypto.randomUUID()}`;
          super(url, typeof options === "string" ? name : { ...options, name });
          track(this.port);
        }
      }
      Object.defineProperty(globalThis, "SharedWorker", {
        configurable: true,
        value: TrackedSharedWorker,
      });
      return;
    }
    const NativeWorker = Worker;
    class TrackedWorker extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        track(this);
      }
    }
    Object.defineProperty(globalThis, "Worker", {
      configurable: true,
      value: TrackedWorker,
    });
  });
}

/** Waits for the engine to publish a network's rules, so Settings opens complete. */
export async function waitForNotifyRules(page: Page): Promise<number> {
  await expect
    .poll(() =>
      page.evaluate(
        () => typeof Reflect.get(globalThis, "trackedNotifyNetwork"),
      ),
    )
    .toBe("number");
  return page.evaluate(() =>
    Number(Reflect.get(globalThis, "trackedNotifyNetwork")),
  );
}

/** Loads the app joined to `ops`, then waits for its rules and for it to settle. */
export async function loadWithRules(
  page: Page,
  irc: IrcTestAccount,
  ops: string,
): Promise<void> {
  await page.goto(irc.url({ autojoin: [ops] }));
  await waitForNotifyRules(page);
  await expect(page.locator("[data-initial-splash]")).toHaveCount(0);
  await expectSettled(page);
}

/** Opens the app with a second channel and a DM from bender, as listed in `chatList`. */
export async function openWithConversations(
  page: Page,
  irc: IrcTestAccount,
  chatList: Locator,
): Promise<NotifyConversations> {
  const ops = irc.channelNamed("ops");
  await loadWithRules(page, irc, ops);
  await expect(chatList.getByRole("button", { name: ops })).toBeVisible();
  const bender = await irc.peer("bender", []);
  bender.privmsg(irc.account, "are you around?");
  await expect(
    chatList.getByRole("button", {
      name: new RegExp(`^${bender.nickname}`, "u"),
    }),
  ).toBeVisible();
  await expectSettled(page);
  return { ops, bender: bender.nickname };
}

/**
 * Gives each conversation an exception through the request its menus will
 * send (design 41 steps 9 and 10), which don't exist yet, and returns the
 * rows Settings should list.
 */
export async function addExceptions(
  page: Page,
  irc: IrcTestAccount,
  { ops, bender }: NotifyConversations,
): Promise<string[]> {
  await changeConversationNotify(page, channel(irc.channel), {
    kind: "mute",
    muted: true,
  });
  await changeConversationNotify(page, channel(ops), {
    kind: "conversation_level",
    level: "mentions",
  });
  await changeConversationNotify(
    page,
    { kind: "direct", nick: bender },
    { kind: "mute", muted: true },
  );
  return [
    `${ops}Mentions onlyReset`,
    `${irc.channel}MutedReset`,
    `${bender}MutedReset`,
  ];
}

export function exceptionRows(settings: Locator): Locator {
  return settings
    .getByRole("list", { name: "Exceptions" })
    .getByRole("listitem");
}

/** The fixture's names are already lowercase, which is how the rules name them. */
function channel(name: string): NotifyConversation {
  return { kind: "channel", name };
}

async function changeConversationNotify(
  page: Page,
  conversation: NotifyConversation,
  change: ConversationChange,
): Promise<void> {
  const networkId = await waitForNotifyRules(page);
  await sendEngineRequest(
    page,
    {
      type: "change_notify",
      network_id: networkId,
      change: { ...change, conversation },
    },
    "command_result",
  );
}

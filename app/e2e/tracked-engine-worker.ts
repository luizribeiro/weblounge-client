import type { Page } from "@playwright/test";

export async function trackDedicatedEngine(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "SharedWorker", {
      configurable: true,
      value: undefined,
    });
    const NativeWorker = Worker;
    class TrackedWorker extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        Reflect.set(globalThis, "trackedEnginePort", this);
      }
    }
    Object.defineProperty(globalThis, "Worker", {
      configurable: true,
      value: TrackedWorker,
    });
  });
}

export async function notificationPromptDismissed(
  page: Page,
): Promise<boolean> {
  const loaded = await sendEngineRequest(
    page,
    { type: "load_notification_prompt_dismissal" },
    "notification_prompt_dismissal_loaded",
  );
  if (typeof loaded.dismissed !== "boolean")
    throw new Error("notification prompt dismissal is not a boolean");
  return loaded.dismissed;
}

export async function dismissNotificationPrompt(page: Page): Promise<void> {
  await sendEngineRequest(
    page,
    { type: "dismiss_notification_prompt" },
    "command_result",
  );
}

// Uses the page's own engine port, so replies take the worker routing the app
// relies on.
export function sendEngineRequest(
  page: Page,
  request: Record<string, unknown>,
  replyType: string,
): Promise<Record<string, unknown>> {
  return page.evaluate(
    ({ request, replyType }) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const port = Reflect.get(globalThis, "trackedEnginePort");
        if (!(port instanceof Worker || port instanceof MessagePort)) {
          reject(new Error("the page's engine port is not tracked"));
          return;
        }
        const id = crypto.randomUUID();
        const onMessage = (event: Event) => {
          if (!(event instanceof MessageEvent)) return;
          const message: unknown = event.data;
          if (typeof message !== "object" || message === null) return;
          const reply: Record<string, unknown> = { ...message };
          if (reply.id !== id && reply.command_id !== id) return;
          if (reply.type === replyType) {
            port.removeEventListener("message", onMessage);
            resolve(reply);
          } else if (
            reply.type === "command_result" ||
            reply.type === "command_rejected"
          ) {
            port.removeEventListener("message", onMessage);
            reject(
              new Error(
                `${request.type} ended without ${replyType}: ${reply.type}`,
              ),
            );
          }
        };
        port.addEventListener("message", onMessage);
        port.postMessage({ type: "request", payload: { id, request } });
      }),
    { request, replyType },
  );
}

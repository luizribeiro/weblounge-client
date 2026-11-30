import type { NotificationPresentation } from "./push-notification";

/** Shows the detail over a generic fallback that already alerted, so it replaces it quietly. */
export async function replaceDeadlineFallback(
  fallback: NotificationPresentation,
  replacement: NotificationPresentation,
  present: (presentation: NotificationPresentation) => Promise<void>,
): Promise<boolean> {
  const fallbackId = fallback.fallbackId;
  const tag = fallback.options.tag;
  if (fallbackId === undefined || tag === undefined) return false;
  const { renotify: _alreadyAlerted, ...options } = replacement.options;
  await present({
    ...replacement,
    options: {
      ...options,
      silent: true,
      tag,
      data: replacementData(
        replacement.options.data,
        fallbackId,
        replacement.options.tag,
      ),
    },
  });
  return true;
}

/** A chat notification names its conversation; an invite has only its channel's tag. */
function replacementData(
  data: unknown,
  fallbackId: string,
  tag: string | undefined,
): unknown {
  if (typeof data !== "object" || data === null)
    return { fallbackId, conversationTag: tag };
  const conversationTag =
    "conversationTag" in data && typeof data.conversationTag === "string"
      ? data.conversationTag
      : tag;
  return { ...data, fallbackId, conversationTag };
}

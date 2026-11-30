import { type Accessor, createEffect } from "solid-js";
import type { EngineMessageKey } from "../../engine/generated/EngineMessageKey";
import type { NetworkId } from "../../engine/generated/NetworkId";
import type { NotifyChange } from "../../engine/generated/NotifyChange";
import type { NotifyRules } from "../../engine/generated/NotifyRules";
import {
  type NotifySettings,
  saveProblem,
} from "../../features/settings/notify-settings";

interface NotifyFeedbackOptions {
  readonly notify: Accessor<NotifySettings | undefined>;
  readonly onFailure: (reason: EngineMessageKey) => void;
}

/**
 * Sends a change from a control that doesn't show the rules, such as a swipe, and reports why
 * it didn't stick: refused outright, or undone when it couldn't be stored (offline, full).
 * Resolves to whether the engine accepted it.
 */
export type SendNotifyChange = (
  networkId: NetworkId,
  change: NotifyChange,
) => Promise<boolean>;

export function createNotifyFeedback(
  options: NotifyFeedbackOptions,
): SendNotifyChange {
  const rulesShownAtSend = new Map<NetworkId, NotifyRules | undefined>();
  const shownRules = (networkId: NetworkId) =>
    options
      .notify()
      ?.networks.find((network) => network.networkId === networkId)?.rules;
  createEffect(() => {
    for (const { networkId, rules } of options.notify()?.networks ?? []) {
      if (
        !rulesShownAtSend.has(networkId) ||
        rulesShownAtSend.get(networkId) === rules ||
        rules.save.state === "saving"
      )
        continue;
      rulesShownAtSend.delete(networkId);
      const problem = saveProblem(rules.save);
      if (problem !== undefined) options.onFailure(problem);
    }
  });
  return async (networkId, change) => {
    const notify = options.notify();
    if (notify === undefined) return false;
    rulesShownAtSend.set(networkId, shownRules(networkId));
    const refusal = await notify.onChange(networkId, change);
    if (refusal === undefined) return true;
    rulesShownAtSend.delete(networkId);
    options.onFailure(refusal);
    return false;
  };
}

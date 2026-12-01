import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import type { EngineMessageKey } from "../../engine/generated/EngineMessageKey";
import type { NotifySaveState } from "../../engine/generated/NotifySaveState";
import {
  networkNotify,
  notifyRules,
} from "../../features/settings/notify-rules-fixture";
import type { NotifySettings } from "../../features/settings/notify-settings";
import { createNotifyFeedback } from "./notify-feedback";

const mute = {
  kind: "mute",
  conversation: { kind: "channel", name: "#ops" },
  muted: true,
} as const;

function setup(refusal?: EngineMessageKey) {
  const onChange = vi.fn(async () => refusal);
  const [rules, setRules] = createSignal(notifyRules());
  const [refreshed, setRefreshed] = createSignal(0);
  const setSave = (save: NotifySaveState) => setRules(notifyRules({ save }));
  const notify = (): NotifySettings => {
    refreshed();
    return { networks: [networkNotify({ rules: rules() })], onChange };
  };
  const onFailure = vi.fn();
  const send = createRoot(() => createNotifyFeedback({ notify, onFailure }));
  const refresh = () => setRefreshed((count) => count + 1);
  return { onChange, onFailure, refresh, send, setRules, setSave };
}

describe("createNotifyFeedback", () => {
  it("sends the change and stays quiet when it is stored", async () => {
    const { onChange, onFailure, send, setSave } = setup();

    const accepted = send(1, mute);
    setSave({ state: "saving" });
    setSave({ state: "saved" });

    await expect(accepted).resolves.toBe(true);
    expect(onChange).toHaveBeenCalledWith(1, mute);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("reports a change the engine refuses", async () => {
    const { onFailure, send } = setup("engine.notify_rules_full");

    await expect(send(1, mute)).resolves.toBe(false);
    expect(onFailure).toHaveBeenCalledWith("engine.notify_rules_full");
  });

  it("reports a change undone because it couldn't be stored", () => {
    const { onFailure, send, setSave } = setup();

    send(1, mute);
    setSave({ state: "saving" });
    setSave({ state: "failed", message_key: "engine.offline" });

    expect(onFailure).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledWith("engine.offline");
  });

  it("waits for rules newer than the ones shown when the change was sent", () => {
    const { onFailure, refresh, send, setRules, setSave } = setup();
    setRules(notifyRules({ save: { state: "full" } }));

    send(1, mute);
    refresh();
    expect(onFailure).not.toHaveBeenCalled();

    setSave({ state: "full" });
    expect(onFailure).toHaveBeenCalledWith("engine.notify_rules_full");
  });

  it("leaves a failure after its own change was stored to the page that made it", () => {
    const { onFailure, send, setSave } = setup();

    send(1, mute);
    setSave({ state: "saved" });
    setSave({ state: "full" });

    expect(onFailure).not.toHaveBeenCalled();
  });
});

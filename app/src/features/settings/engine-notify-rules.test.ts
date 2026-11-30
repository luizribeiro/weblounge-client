import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { EngineCommandError } from "../../engine/EngineClient";
import type { NetworkProjection } from "../../engine/generated/NetworkProjection";
import type { EngineRequestEnvelope } from "../../engine/protocol";
import { createEngineNotifyRules } from "./engine-notify-rules";
import { fakeEngineClient } from "./fake-engine-client";
import { mutedRandom, notifyRules } from "./notify-rules-fixture";

const weblounge: NetworkProjection = {
  id: 1,
  label: "weblounge.org",
  nickname: "luiz",
  state: "online",
};

const libera: NetworkProjection = { ...weblounge, id: 2, label: "Libera" };

function refuseWith(messageKey: "engine.notify_rules_full" | "engine.offline") {
  return (request: EngineRequestEnvelope) =>
    Promise.reject(
      new EngineCommandError({
        type: "command_rejected",
        id: request.id,
        message_key: messageKey,
        values: {},
      }),
    );
}

function setup(engine = fakeEngineClient()) {
  const [networks, setNetworks] = createSignal<readonly NetworkProjection[]>([
    weblounge,
  ]);
  const { notify, dispose } = createRoot((dispose) => ({
    notify: createEngineNotifyRules({
      client: () => engine.client,
      started: () => true,
      networks,
    }),
    dispose,
  }));
  return { ...engine, dispose, notify, setNetworks };
}

describe("createEngineNotifyRules", () => {
  it("shows each listed network's rules once the engine publishes them", () => {
    const { emit, notify, setNetworks } = setup();
    expect(notify().networks).toEqual([]);

    const rules = notifyRules({ exceptions: [mutedRandom] });
    emit({ type: "notify_rules_changed", network_id: 1, rules });
    emit({ type: "notify_rules_changed", network_id: 9, rules });

    expect(notify().networks).toEqual([
      { networkId: 1, label: "weblounge.org", rules, refusal: undefined },
    ]);

    setNetworks([]);
    expect(notify().networks).toEqual([]);
  });

  it("lists networks in the order the engine lists them", () => {
    const { emit, notify, setNetworks } = setup();
    setNetworks([libera, weblounge]);

    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });
    emit({ type: "notify_rules_changed", network_id: 2, rules: notifyRules() });

    expect(notify().networks.map(({ label }) => label)).toEqual([
      "Libera",
      "weblounge.org",
    ]);
  });

  it("sends a change to the engine without applying it itself", async () => {
    const { emit, notify, sent } = setup();
    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });

    const accepted = notify().onChange(1, {
      kind: "network_level",
      level: "nothing",
    });

    await expect(accepted).resolves.toBeUndefined();
    expect(sent.at(-1)?.request).toEqual({
      type: "change_notify",
      network_id: 1,
      change: { kind: "network_level", level: "nothing" },
    });
    expect(notify().networks[0]?.rules.level).toBeNull();
  });

  it("keeps a refused change's reason beside the control that sent it", async () => {
    const { emit, notify } = setup(
      fakeEngineClient(refuseWith("engine.notify_rules_full")),
    );
    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });

    const refused = notify().onChange(1, {
      kind: "reset",
      conversation: { kind: "channel", name: "#random" },
    });

    await expect(refused).resolves.toBe("engine.notify_rules_full");
    expect(notify().networks[0]?.refusal).toEqual({
      control: "exceptions",
      messageKey: "engine.notify_rules_full",
    });
  });

  it("clears a network's refusal when the next change is sent", async () => {
    let refuse = true;
    const refused = refuseWith("engine.offline");
    const { emit, notify } = setup(
      fakeEngineClient((request) =>
        refuse
          ? refused(request)
          : Promise.resolve({ type: "command_result", id: request.id }),
      ),
    );
    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });
    notify().onChange(1, { kind: "network_level", level: "every" });
    await vi.waitFor(() =>
      expect(notify().networks[0]?.refusal?.control).toBe("level"),
    );

    refuse = false;
    notify().onChange(1, { kind: "network_level", level: "every" });

    expect(notify().networks[0]?.refusal).toBeUndefined();
  });

  it("drops a network's refusal once the engine publishes its rules again", async () => {
    const { emit, notify } = setup(
      fakeEngineClient(refuseWith("engine.notify_rules_full")),
    );
    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });
    notify().onChange(1, {
      kind: "reset",
      conversation: { kind: "channel", name: "#random" },
    });
    await vi.waitFor(() => expect(notify().networks[0]?.refusal).toBeDefined());

    emit({
      type: "notify_rules_changed",
      network_id: 1,
      rules: notifyRules({ level: "nothing" }),
    });

    expect(notify().networks[0]?.refusal).toBeUndefined();
  });

  it("forgets every network's rules when the engine restarts", () => {
    const { emit, notify } = setup();
    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });

    emit({ type: "ready", engine_instance: "second", revision: 0 });

    expect(notify().networks).toEqual([]);
  });

  it("forgets the rules when it stops following the engine", () => {
    const engine = fakeEngineClient();
    const [started, setStarted] = createSignal(true);
    const { notify } = createRoot(() => ({
      notify: createEngineNotifyRules({
        client: () => engine.client,
        started,
        networks: () => [weblounge],
      }),
    }));
    engine.emit({
      type: "notify_rules_changed",
      network_id: 1,
      rules: notifyRules(),
    });

    setStarted(false);

    expect(notify().networks).toEqual([]);
  });

  it("stops listening when disposed", () => {
    const { dispose, emit, notify } = setup();
    dispose();

    emit({ type: "notify_rules_changed", network_id: 1, rules: notifyRules() });

    expect(notify().networks).toEqual([]);
  });
});

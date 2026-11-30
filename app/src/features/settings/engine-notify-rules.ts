import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";
import {
  type EngineClient,
  EngineCommandError,
} from "../../engine/EngineClient";
import type { EngineMessageKey } from "../../engine/generated/EngineMessageKey";
import type { NetworkId } from "../../engine/generated/NetworkId";
import type { NetworkProjection } from "../../engine/generated/NetworkProjection";
import type { NotifyChange } from "../../engine/generated/NotifyChange";
import type { NotifyRules } from "../../engine/generated/NotifyRules";
import {
  type NetworkNotify,
  type NotifyRefusal,
  type NotifySettings,
  notifyControl,
} from "./notify-settings";

interface EngineNotifyRulesOptions {
  readonly client: () => EngineClient | undefined;
  readonly started: Accessor<boolean>;
  readonly networks: Accessor<readonly NetworkProjection[]>;
}

function withEntry<V>(
  map: ReadonlyMap<NetworkId, V>,
  networkId: NetworkId,
  value: V | undefined,
): ReadonlyMap<NetworkId, V> {
  const next = new Map(map);
  if (value === undefined) next.delete(networkId);
  else next.set(networkId, value);
  return next;
}

/** Each network's rules as the engine last published them, and the last refused change. */
export function createEngineNotifyRules(
  options: EngineNotifyRulesOptions,
): Accessor<NotifySettings> {
  const [rules, setRules] = createSignal<ReadonlyMap<NetworkId, NotifyRules>>(
    new Map(),
  );
  const [refusals, setRefusals] = createSignal<
    ReadonlyMap<NetworkId, NotifyRefusal>
  >(new Map());
  const forgetAll = () => {
    setRules(new Map());
    setRefusals(new Map());
  };
  createEffect(() => {
    const client = options.client();
    if (!options.started() || client === undefined) return;
    onCleanup(forgetAll);
    onCleanup(
      client.subscribe((message) => {
        if (message.type === "ready") forgetAll();
        else if (message.type === "notify_rules_changed") {
          setRules((current) =>
            withEntry(current, message.network_id, message.rules),
          );
          setRefusals((current) =>
            withEntry(current, message.network_id, undefined),
          );
        }
      }),
    );
  });
  const onChange = async (
    networkId: NetworkId,
    change: NotifyChange,
  ): Promise<EngineMessageKey | undefined> => {
    const client = options.client();
    if (client === undefined) return undefined;
    setRefusals((current) => withEntry(current, networkId, undefined));
    try {
      await client.send({
        id: crypto.randomUUID(),
        request: { type: "change_notify", network_id: networkId, change },
      });
      return undefined;
    } catch (error: unknown) {
      if (!(error instanceof EngineCommandError)) return undefined;
      const refusal: NotifyRefusal = {
        control: notifyControl(change),
        messageKey: error.rejection.message_key,
      };
      setRefusals((current) => withEntry(current, networkId, refusal));
      return refusal.messageKey;
    }
  };
  const networks = createMemo(() =>
    options.networks().flatMap((network): NetworkNotify[] => {
      const shown = rules().get(network.id);
      return shown === undefined
        ? []
        : [
            {
              networkId: network.id,
              label: network.label,
              rules: shown,
              refusal: refusals().get(network.id),
            },
          ];
    }),
  );
  return createMemo(() => ({ networks: networks(), onChange }));
}

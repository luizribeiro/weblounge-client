import type { EngineMessageKey } from "../../engine/generated/EngineMessageKey";
import type { NetworkId } from "../../engine/generated/NetworkId";
import type { NotifyChange } from "../../engine/generated/NotifyChange";
import type { NotifyException } from "../../engine/generated/NotifyException";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { NotifyRules } from "../../engine/generated/NotifyRules";
import type { NotifySaveState } from "../../engine/generated/NotifySaveState";
import type { NotifySource } from "../../engine/generated/NotifySource";
import {
  conversationLevelLabel,
  networkLevelLabel,
} from "../../notify/notify-levels";
import { type MessageKey, t } from "../../strings";
import type { SettingNote } from "./SettingStatus";

/** The part of Settings a change came from, so a refusal shows beside it. */
export type NotifyControl = "level" | "exceptions";

export interface NotifyRefusal {
  readonly control: NotifyControl;
  readonly messageKey: EngineMessageKey;
}

export interface NetworkNotify {
  readonly networkId: NetworkId;
  readonly label: string;
  readonly rules: NotifyRules;
  readonly refusal: NotifyRefusal | undefined;
}

/** Every connected network's rules, in the order the networks are listed. */
export interface NotifySettings {
  readonly networks: readonly NetworkNotify[];
  /** Resolves to the engine's reason when it refuses the change. */
  readonly onChange: (
    networkId: NetworkId,
    change: NotifyChange,
  ) => Promise<EngineMessageKey | undefined>;
}

/** The rules to show, once at least one network's have loaded. */
export function shownNotify(
  notify: NotifySettings | undefined,
): NotifySettings | undefined {
  return notify !== undefined && notify.networks.length > 0
    ? notify
    : undefined;
}

export interface NotifyExceptionRow {
  readonly networkId: NetworkId;
  /** The network's name, only when exceptions from several networks share the list. */
  readonly network: string | undefined;
  readonly exception: NotifyException;
}

const sourceLabels: Readonly<Record<NotifySource, MessageKey>> = {
  server: "settings.notify.source.server",
  device: "settings.notify.source.device",
};

export function notifyControl(change: NotifyChange): NotifyControl {
  return change.kind === "network_level" ? "level" : "exceptions";
}

export function networkLevel(rules: NotifyRules): NotifyLevel {
  return rules.level ?? rules.default;
}

export function sourceLabel(source: NotifySource): string {
  return t(sourceLabels[source]);
}

/** Where every network keeps its rules, or undefined when they differ. */
export function sharedSource(
  networks: readonly NetworkNotify[],
): NotifySource | undefined {
  const sources = new Set(networks.map(({ rules }) => rules.source));
  return sources.size === 1 ? [...sources][0] : undefined;
}

/** A muted channel's mentions still notify, but "Muted" is what its owner chose to see. */
export function exceptionValue({ muted, level }: NotifyException): string {
  return conversationLevelLabel(muted || level === null ? "muted" : level);
}

export function exceptionName(exception: NotifyException): string {
  const { conversation } = exception;
  return conversation.kind === "channel"
    ? conversation.name
    : conversation.nick;
}

export function exceptionRows(
  networks: readonly NetworkNotify[],
): readonly NotifyExceptionRow[] {
  const named = networks.length > 1;
  return networks.flatMap(({ networkId, label, rules }) =>
    rules.exceptions.map((exception) => ({
      networkId,
      network: named ? label : undefined,
      exception,
    })),
  );
}

/** Why the rules shown aren't the stored ones, when they aren't. */
export function saveProblem(
  save: NotifySaveState,
): EngineMessageKey | undefined {
  switch (save.state) {
    case "saved":
    case "saving":
      return undefined;
    case "failed":
      return save.message_key;
    case "full":
      return "engine.notify_rules_full";
    case "newer_format":
      return "engine.notify_rules_newer_format";
  }
}

function saveNote(save: NotifySaveState): SettingNote | undefined {
  const problem = saveProblem(save);
  if (problem === undefined) return undefined;
  return {
    text: t(problem),
    tone: save.state === "newer_format" ? "neutral" : "error",
  };
}

/** A refused change outranks the save state: it is the newer news. */
export function controlNote(
  network: NetworkNotify,
  control: NotifyControl,
): SettingNote | undefined {
  return refusalNote(network.refusal, control) ?? saveNote(network.rules.save);
}

export function refusalNote(
  refusal: NotifyRefusal | undefined,
  control: NotifyControl,
): SettingNote | undefined {
  return refusal?.control === control
    ? { text: t(refusal.messageKey), tone: "error" }
    : undefined;
}

/** The phone root row's value: one network's level, or that they differ. */
export function notifySummary(
  networks: readonly NetworkNotify[],
): string | undefined {
  const levels = new Set(networks.map(({ rules }) => networkLevel(rules)));
  if (levels.size > 1) return t("settings.notify.summary.mixed");
  const [level] = levels;
  return level === undefined ? undefined : networkLevelLabel(level);
}

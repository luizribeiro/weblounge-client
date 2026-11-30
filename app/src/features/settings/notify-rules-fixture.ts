import type { NotifyException } from "../../engine/generated/NotifyException";
import type { NotifyRules } from "../../engine/generated/NotifyRules";
import type { NetworkNotify } from "./notify-settings";

export const mutedRandom: NotifyException = {
  conversation: { kind: "channel", name: "#random" },
  level: null,
  muted: true,
};

export const opsOnMentions: NotifyException = {
  conversation: { kind: "channel", name: "#ops" },
  level: "mentions",
  muted: false,
};

export const mutedBender: NotifyException = {
  conversation: { kind: "direct", nick: "bender" },
  level: null,
  muted: true,
};

export function notifyRules(overrides: Partial<NotifyRules> = {}): NotifyRules {
  return {
    source: "server",
    default: "every",
    level: null,
    save: { state: "saved" },
    exceptions: [],
    ...overrides,
  };
}

export function networkNotify(
  overrides: Partial<NetworkNotify> = {},
): NetworkNotify {
  return {
    networkId: 1,
    label: "weblounge.org",
    rules: notifyRules(),
    refusal: undefined,
    ...overrides,
  };
}

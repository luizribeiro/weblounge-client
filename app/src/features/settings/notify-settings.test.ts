import { describe, expect, it } from "vitest";
import {
  mutedBender,
  mutedRandom,
  networkNotify,
  notifyRules,
  opsOnMentions,
} from "./notify-rules-fixture";
import {
  exceptionName,
  exceptionRows,
  exceptionValue,
  levelLabel,
  levelNote,
  networkLevel,
  notifyControl,
  notifySummary,
  refusalNote,
  sharedSource,
} from "./notify-settings";

describe("notify settings", () => {
  it("reads the chosen level, else the network's default", () => {
    expect(networkLevel(notifyRules({ default: "mentions" }))).toBe("mentions");
    expect(
      networkLevel(notifyRules({ default: "mentions", level: "nothing" })),
    ).toBe("nothing");
  });

  it("shortens only the mentions label for the phone", () => {
    expect(levelLabel("mentions")).toBe("Mentions & DMs");
    expect(levelLabel("mentions", true)).toBe("Mentions");
    expect(levelLabel("every", true)).toBe("Every message");
    expect(levelLabel("nothing", true)).toBe("Nothing");
  });

  it("names and values each exception as the mockup does", () => {
    const everyGeneral = {
      conversation: { kind: "channel", name: "#general" },
      level: "every",
      muted: false,
    } as const;
    const quietLobby = {
      conversation: { kind: "channel", name: "#lobby" },
      level: "nothing",
      muted: false,
    } as const;
    const mutedOnEvery = { ...everyGeneral, muted: true };

    expect(
      [mutedRandom, opsOnMentions, mutedBender, everyGeneral, quietLobby].map(
        (exception) => [exceptionName(exception), exceptionValue(exception)],
      ),
    ).toEqual([
      ["#random", "Muted"],
      ["#ops", "Mentions only"],
      ["bender", "Muted"],
      ["#general", "Every message"],
      ["#lobby", "Nothing"],
    ]);
    expect(exceptionValue(mutedOnEvery)).toBe("Muted");
  });

  it("lists every network's exceptions in the engine's order", () => {
    const rows = exceptionRows([
      networkNotify({
        rules: notifyRules({ exceptions: [opsOnMentions, mutedBender] }),
      }),
      networkNotify({
        networkId: 2,
        label: "Libera",
        rules: notifyRules({ exceptions: [mutedRandom] }),
      }),
    ]);

    expect(rows).toEqual([
      { networkId: 1, network: "weblounge.org", exception: opsOnMentions },
      { networkId: 1, network: "weblounge.org", exception: mutedBender },
      { networkId: 2, network: "Libera", exception: mutedRandom },
    ]);
    expect(
      exceptionRows([
        networkNotify({ rules: notifyRules({ exceptions: [mutedBender] }) }),
      ]),
    ).toEqual([{ networkId: 1, network: undefined, exception: mutedBender }]);
  });

  it("says where the rules live only when every network agrees", () => {
    const server = networkNotify();
    const device = networkNotify({
      networkId: 2,
      rules: notifyRules({ source: "device" }),
    });

    expect(sharedSource([server])).toBe("server");
    expect(sharedSource([device])).toBe("device");
    expect(sharedSource([server, device])).toBeUndefined();
    expect(sharedSource([])).toBeUndefined();
  });

  it("sends a refusal to the control whose change was refused", () => {
    expect(notifyControl({ kind: "network_level", level: "every" })).toBe(
      "level",
    );
    expect(
      notifyControl({
        kind: "reset",
        conversation: { kind: "channel", name: "#ops" },
      }),
    ).toBe("exceptions");

    const full = {
      control: "exceptions",
      messageKey: "engine.notify_rules_full",
    } as const;
    expect(refusalNote(full, "level")).toBeUndefined();
    expect(refusalNote(full, "exceptions")).toEqual({
      text: "Too many exceptions on this network. Reset one first.",
      tone: "error",
    });
  });

  it.each([
    [{ state: "saved" } as const, undefined],
    [{ state: "saving" } as const, undefined],
    [
      { state: "failed", message_key: "engine.offline" } as const,
      { text: "That command needs a connection.", tone: "error" },
    ],
    [
      { state: "full" } as const,
      {
        text: "Too many exceptions on this network. Reset one first.",
        tone: "error",
      },
    ],
    [
      { state: "newer_format" } as const,
      { text: "Set by a newer weblounge.", tone: "neutral" },
    ],
  ])("shows the %o save state beside the level", (save, note) => {
    expect(levelNote(networkNotify({ rules: notifyRules({ save }) }))).toEqual(
      note,
    );
  });

  it("puts a refused level change ahead of the save state", () => {
    const network = networkNotify({
      rules: notifyRules({ save: { state: "full" } }),
      refusal: { control: "level", messageKey: "engine.offline" },
    });

    expect(levelNote(network)?.text).toBe("That command needs a connection.");
  });

  it("summarises one level, or that networks differ", () => {
    expect(notifySummary([])).toBeUndefined();
    expect(notifySummary([networkNotify()])).toBe("Every message");
    expect(
      notifySummary([
        networkNotify({ rules: notifyRules({ level: "mentions" }) }),
        networkNotify({
          networkId: 2,
          rules: notifyRules({ default: "mentions" }),
        }),
      ]),
    ).toBe("Mentions & DMs");
    expect(
      notifySummary([
        networkNotify(),
        networkNotify({
          networkId: 2,
          rules: notifyRules({ level: "nothing" }),
        }),
      ]),
    ).toBe("Set per network");
  });
});

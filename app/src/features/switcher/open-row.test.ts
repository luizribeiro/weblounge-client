import { describe, expect, it } from "vitest";
import type { OpenRow } from "../../engine/generated/OpenRow";
import { openRowIntent, openRowKey, openRowView } from "./open-row";

const rows = {
  person: { type: "person", nick: "carol", presence: "away", bot: false },
  bot: { type: "person", nick: "bender", presence: null, bot: true },
  channel: {
    type: "channel",
    name: "#music",
    topic: "what's playing right now",
    users: 15,
  },
  joined: {
    type: "joined",
    name: "#lounge",
    topic: "the living room",
    buffer_id: 7,
  },
  untitled: { type: "joined", name: "#ops", topic: "", buffer_id: 9 },
  newChannel: { type: "new_channel", name: "#knitting" },
} as const satisfies Record<string, OpenRow>;

describe("open rows", () => {
  it.each([
    [rows.person, { kind: "direct", nick: "carol" }],
    [rows.channel, { kind: "join", channel: "#music" }],
    [rows.newChannel, { kind: "join", channel: "#knitting" }],
    [rows.joined, { kind: "show", bufferId: 7 }],
  ] as const)("opens a %o row", (row, intent) => {
    expect(openRowIntent(row)).toEqual(intent);
  });

  it("keys each row by the conversation it opens", () => {
    expect(Object.values(rows).map(openRowKey)).toEqual([
      "person-carol",
      "person-bender",
      "channel-#music",
      "joined-#lounge",
      "joined-#ops",
      "new_channel-#knitting",
    ]);
  });

  it("shows a person's presence or bot mark and nothing else", () => {
    expect(openRowView(rows.person)).toEqual({
      prefix: {
        kind: "direct",
        title: "carol",
        peer_bot: false,
        peer_presence: "away",
      },
      name: "carol",
      suffix: undefined,
      users: undefined,
      label: "carol, away",
    });
    expect(openRowView(rows.bot)).toMatchObject({
      prefix: { peer_bot: true },
      label: "bender, bot",
    });
  });

  it("shows a listed channel's topic and user count", () => {
    expect(openRowView(rows.channel)).toEqual({
      prefix: { kind: "channel", title: "#music" },
      name: "music",
      suffix: "what's playing right now",
      users: 15,
      label: "#music, what's playing right now, 15 users",
    });
  });

  it("counts a lone user in the singular", () => {
    expect(openRowView({ ...rows.channel, users: 1 }).label).toBe(
      "#music, what's playing right now, 1 user",
    );
  });

  it("leaves a joined channel's slot empty", () => {
    expect(openRowView(rows.joined)).toMatchObject({
      name: "lounge",
      suffix: "the living room",
      users: undefined,
      label: "#lounge, the living room",
    });
    expect(openRowView(rows.untitled)).toMatchObject({
      suffix: undefined,
      label: "#ops",
    });
  });

  it("names a new channel by what was typed", () => {
    expect(openRowView(rows.newChannel)).toEqual({
      prefix: { kind: "channel", title: "#knitting" },
      name: "knitting",
      suffix: undefined,
      users: undefined,
      label: "#knitting, new channel",
    });
  });
});

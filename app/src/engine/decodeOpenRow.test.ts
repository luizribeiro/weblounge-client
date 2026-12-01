import { describe, expect, it } from "vitest";
import { decodeOpenRow } from "./decodeOpenRow";

describe("decodeOpenRow", () => {
  it("accepts every row the engine sends", () => {
    for (const row of [
      { type: "person", nick: "pgray", presence: "online", bot: false },
      { type: "person", nick: "bender", presence: null, bot: true },
      {
        type: "channel",
        name: "#music",
        topic: "what's playing right now",
        users: 15,
      },
      { type: "channel", name: "#ops", topic: null, users: 4 },
      {
        type: "joined",
        name: "#lounge",
        topic: "the living room",
        buffer_id: 2,
      },
      { type: "new_channel", name: "#knitting" },
    ]) {
      expect(decodeOpenRow(row)).toEqual(row);
    }
  });

  it("rejects malformed rows", () => {
    for (const value of [
      null,
      "#music",
      { type: "person", nick: "carol", presence: "invisible", bot: false },
      { type: "person", nick: "carol", presence: null },
      { type: "channel", name: "#music", topic: null },
      { type: "channel", name: "#music", topic: 7, users: 15 },
      { type: "joined", name: "#lounge", topic: null },
      { type: "new_channel" },
      { type: "group", name: "#lounge" },
    ]) {
      expect(decodeOpenRow(value)).toBeUndefined();
    }
  });
});

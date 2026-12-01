import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";
import type { OpenRow } from "../../engine/generated/OpenRow";
import type { EngineRequestEnvelope } from "../../engine/protocol";
import { createOpenSearch } from "./open-search";

const music: OpenRow = {
  type: "channel",
  name: "#music",
  topic: "what's playing right now",
  users: 15,
};
const carol: OpenRow = {
  type: "person",
  nick: "carol",
  presence: "away",
  bot: false,
};

function harness() {
  const sent: EngineRequestEnvelope[] = [];
  let next = 0;
  const search = createRoot(() =>
    createOpenSearch(
      (envelope) => sent.push(envelope),
      () => `search-${++next}`,
    ),
  );
  const answer = (
    commandId: string,
    query: string,
    rows: readonly OpenRow[],
    pending = false,
  ) =>
    search.handle({
      type: "open_results",
      command_id: commandId,
      network_id: 1,
      query,
      rows: [...rows],
      pending,
    });
  return { answer, search, sent };
}

describe("open search", () => {
  it("asks the engine for each query in the omnibar's scope", () => {
    const { search, sent } = harness();

    search.search(1, "mu", "panel");
    search.search(1, "carol", "switcher");

    expect(sent).toEqual([
      {
        id: "search-1",
        request: {
          type: "search_open",
          network_id: 1,
          query: "mu",
          scope: "panel",
        },
      },
      {
        id: "search-2",
        request: {
          type: "search_open",
          network_id: 1,
          query: "carol",
          scope: "switcher",
        },
      },
    ]);
  });

  it("shows only the answer to the latest search", () => {
    const { answer, search } = harness();

    search.search(1, "m", "panel");
    search.search(1, "mu", "panel");
    answer("search-1", "m", [carol]);
    expect(search.results()).toBeUndefined();

    answer("search-2", "mu", [music], true);
    expect(search.results()).toEqual({
      query: "mu",
      rows: [music],
      pending: true,
    });
  });

  it("keeps the rows shown until the answer, and while a lookup could still add to it", () => {
    const { answer, search } = harness();
    search.search(1, "car", "panel");
    answer("search-1", "car", [carol]);

    search.search(1, "carx", "panel");
    expect(search.results()).toEqual({
      query: "car",
      rows: [carol],
      pending: true,
    });
    answer("search-2", "carx", [], true);
    expect(search.results()).toEqual({
      query: "carx",
      rows: [carol],
      pending: true,
    });

    answer("search-2", "carx", []);
    expect(search.results()).toEqual({
      query: "carx",
      rows: [],
      pending: false,
    });
  });

  it("starts empty when the scope or network changes", () => {
    const { answer, search } = harness();
    search.search(1, "carol", "panel");
    answer("search-1", "carol", [carol]);

    search.search(1, "carol", "switcher");
    expect(search.results()).toBeUndefined();
    answer("search-2", "carol", [carol]);
    search.search(2, "carol", "switcher");
    expect(search.results()).toBeUndefined();
  });

  it("searches again when the network's sources change", () => {
    const { answer, search, sent } = harness();
    search.search(1, "carol", "panel");
    answer("search-1", "carol", [], true);

    search.handle({ type: "open_sources_changed", network_id: 2 });
    expect(sent).toHaveLength(1);
    search.handle({ type: "open_sources_changed", network_id: 1 });

    expect(sent.at(-1)).toEqual({
      id: "search-2",
      request: {
        type: "search_open",
        network_id: 1,
        query: "carol",
        scope: "panel",
      },
    });
    answer("search-1", "carol", []);
    expect(search.results()?.pending).toBe(true);
    answer("search-2", "carol", [carol]);
    expect(search.results()?.rows).toEqual([carol]);
  });

  it("stops listening once closed", () => {
    const { answer, search, sent } = harness();
    search.search(1, "carol", "panel");
    answer("search-1", "carol", [carol]);

    search.close();
    search.handle({ type: "open_sources_changed", network_id: 1 });
    answer("search-1", "carol", [carol]);

    expect(search.results()).toBeUndefined();
    expect(sent).toHaveLength(1);
  });
});

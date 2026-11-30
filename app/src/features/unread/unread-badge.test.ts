import { describe, expect, it } from "vitest";
import { badgeCountLabel, unreadBadge } from "./unread-badge";

describe("unreadBadge", () => {
  it.each([
    ["no unread", 0, 0, undefined],
    [
      "channel unread without mentions",
      3,
      0,
      { count: "3", kind: "unread", label: "3 unread" },
    ],
    [
      "channel unread including one mention",
      3,
      1,
      {
        count: "3",
        kind: "mention",
        label: "3 unread, including mentions",
      },
    ],
    [
      "unread direct messages",
      2,
      2,
      {
        count: "2",
        kind: "mention",
        label: "2 unread, including mentions",
      },
    ],
    [
      "counts over 99",
      100,
      0,
      { count: "99+", kind: "unread", label: "99+ unread" },
    ],
  ] as const)("derives %s", (_name, unread, mentions, expected) => {
    expect(unreadBadge({ mentions, unread })).toEqual(expected);
  });

  it("marks a muted conversation's count quiet unless a mention notifies", () => {
    expect(unreadBadge({ mentions: 0, unread: 4, quiet: true })).toEqual({
      count: "4",
      kind: "quiet",
      label: "4 unread, muted",
    });
    expect(unreadBadge({ mentions: 1, unread: 4 })?.kind).toBe("mention");
  });
});

describe("badgeCountLabel", () => {
  it.each([
    [1, "1"],
    [99, "99"],
    [100, "99+"],
  ])("labels %i as %s", (count, label) => {
    expect(badgeCountLabel(count)).toBe(label);
  });
});

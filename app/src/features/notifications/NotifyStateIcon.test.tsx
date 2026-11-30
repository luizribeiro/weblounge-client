import { render } from "@solidjs/testing-library";
import { describe, expect, it } from "vitest";
import { NotifyStateIcon } from "./NotifyStateIcon";

describe("NotifyStateIcon", () => {
  it.each([
    ["every", "bell"],
    ["mentions", "at"],
    ["nothing", "bell-off"],
    ["muted", "bell-off"],
  ] as const)("draws %s as the %s icon", (state, icon) => {
    const { container } = render(() => (
      <NotifyStateIcon class="mark" state={state} />
    ));

    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("data-icon", icon);
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("mark");
  });
});

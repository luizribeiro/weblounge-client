import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { NotifyExceptions } from "./NotifyExceptions";
import {
  mutedBender,
  mutedRandom,
  networkNotify,
  notifyRules,
  opsOnMentions,
} from "./notify-rules-fixture";
import type { NetworkNotify, NotifySettings } from "./notify-settings";

const threeExceptions = networkNotify({
  rules: notifyRules({
    exceptions: [opsOnMentions, mutedRandom, mutedBender],
  }),
});

function renderExceptions(
  networks: readonly NetworkNotify[],
  onChange: NotifySettings["onChange"] = vi.fn(),
) {
  return render(() => <NotifyExceptions notify={{ networks, onChange }} />);
}

function rowTexts(): string[] {
  return within(screen.getByRole("list", { name: "Exceptions" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

describe("NotifyExceptions", () => {
  it("lists every exception with its value, in the engine's order", () => {
    renderExceptions([threeExceptions]);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Exceptions 3",
    );
    expect(rowTexts()).toEqual([
      "#opsMentions onlyReset",
      "#randomMutedReset",
      "benderMutedReset",
    ]);
  });

  it("leaves the section out when nothing differs from the default", () => {
    renderExceptions([networkNotify()]);

    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("resets one conversation on its own network", () => {
    const onChange = vi.fn();
    renderExceptions(
      [networkNotify({ networkId: 4, rules: threeExceptions.rules })],
      onChange,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset bender" }));

    expect(onChange).toHaveBeenCalledWith(4, {
      kind: "reset",
      conversation: { kind: "direct", nick: "bender" },
    });
  });

  it("names each exception's network when several networks have some", () => {
    renderExceptions([
      networkNotify({ rules: notifyRules({ exceptions: [opsOnMentions] }) }),
      networkNotify({
        networkId: 2,
        label: "Libera",
        rules: notifyRules({ exceptions: [mutedRandom] }),
      }),
    ]);

    expect(rowTexts()).toEqual([
      "#opsweblounge.orgMentions onlyReset",
      "#randomLiberaMutedReset",
    ]);
  });

  it("moves focus to the next exception when Reset removes one", () => {
    const [networks, setNetworks] = createSignal([threeExceptions]);
    render(() => (
      <NotifyExceptions notify={{ networks: networks(), onChange: vi.fn() }} />
    ));
    const reset = screen.getByRole("button", { name: "Reset #random" });
    reset.focus();

    setNetworks([
      networkNotify({
        rules: notifyRules({ exceptions: [opsOnMentions, mutedBender] }),
      }),
    ]);

    expect(screen.getByRole("button", { name: "Reset bender" })).toHaveFocus();
  });

  it("moves focus to the chosen level when Reset removes the last exception", () => {
    const [networks, setNetworks] = createSignal([
      networkNotify({ rules: notifyRules({ exceptions: [mutedRandom] }) }),
    ]);
    render(() => (
      <div>
        <input checked name="level" type="radio" value="every" />
        <NotifyExceptions
          notify={{ networks: networks(), onChange: vi.fn() }}
        />
      </div>
    ));
    screen.getByRole("button", { name: "Reset #random" }).focus();

    setNetworks([networkNotify()]);

    expect(screen.getByRole("radio")).toHaveFocus();
  });

  it("shows why a reset was refused under the list", () => {
    renderExceptions([
      {
        ...threeExceptions,
        refusal: { control: "exceptions", messageKey: "engine.offline" },
      },
    ]);

    expect(screen.getByRole("status")).toHaveTextContent(
      "That command needs a connection.",
    );
    expect(
      screen.getByRole("list", { name: "Exceptions" }),
    ).toHaveAccessibleDescription("That command needs a connection.");
  });

  it("leaves a refused level change to the level control", () => {
    renderExceptions([
      {
        ...threeExceptions,
        refusal: { control: "level", messageKey: "engine.offline" },
      },
    ]);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("NotifyExceptions on the phone", () => {
  it("opens each exception's conversation page instead of offering Reset", () => {
    const onOpen = vi.fn();
    render(() => (
      <NotifyExceptions
        notify={{ networks: [threeExceptions], onChange: vi.fn() }}
        onOpen={onOpen}
      />
    ));

    expect(screen.queryByRole("button", { name: /^Reset/u })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "bender Muted" }));
    expect(onOpen).toHaveBeenCalledWith({
      networkId: 1,
      network: undefined,
      exception: mutedBender,
    });
  });
});

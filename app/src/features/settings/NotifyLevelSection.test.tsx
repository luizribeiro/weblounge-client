import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  installPlatformEnvironment,
  type PlatformTarget,
} from "../../platform/environment";
import { NotifyLevelSection } from "./NotifyLevelSection";
import { networkNotify, notifyRules } from "./notify-rules-fixture";
import type { NetworkNotify, NotifySettings } from "./notify-settings";

function installTarget(target: PlatformTarget): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  installPlatformEnvironment(document.body, window, { target });
}

function renderSection(
  networks: readonly NetworkNotify[],
  onChange: NotifySettings["onChange"] = vi.fn(),
) {
  return render(() => <NotifyLevelSection notify={{ networks, onChange }} />);
}

const libera = networkNotify({
  networkId: 2,
  label: "Libera",
  rules: notifyRules({ source: "device", default: "mentions" }),
});

describe("NotifyLevelSection", () => {
  beforeEach(() => installTarget("web"));

  it("offers one unlabelled level control for a single network", () => {
    renderSection([networkNotify()]);

    const group = screen.getByRole("radiogroup", { name: "Notify me about" });
    expect(group).toHaveAccessibleDescription(
      "Channels and DMs can override this.",
    );
    expect(screen.getByRole("radio", { name: "Every message" })).toBeChecked();
    expect(
      screen.getAllByRole("radio").map((radio) => radio.getAttribute("value")),
    ).toEqual(["every", "mentions", "nothing"]);
    expect(screen.getByRole("radio", { name: "Mentions & DMs" })).toBeVisible();
    expect(screen.queryByText("weblounge.org")).toBeNull();
  });

  it("says the server keeps the rules for all your devices", () => {
    renderSection([networkNotify()]);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Notify me about all your devices",
    );
  });

  it("says plainly when only this device keeps the rules", () => {
    renderSection([libera]);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Notify me about this device",
    );
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
      "Channels and DMs can override this. On this network these apply while weblounge is open.",
    );
    expect(screen.getByRole("radio", { name: "Mentions & DMs" })).toBeChecked();
  });

  it("names each network's control when there are several", () => {
    renderSection([networkNotify(), { ...libera, rules: notifyRules() }]);

    expect(
      screen.getByRole("radiogroup", {
        name: "Notify me about weblounge.org",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("radiogroup", { name: "Notify me about Libera" }),
    ).toBeVisible();
  });

  it("names each network's source when the networks keep them in different places", () => {
    renderSection([networkNotify(), libera]);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      /^Notify me about$/u,
    );
    expect(
      screen.getByRole("radiogroup", {
        name: "Notify me about weblounge.org · all your devices",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("radiogroup", {
        name: "Notify me about Libera · this device",
      }),
    ).toBeVisible();
  });

  it("sends the chosen level for its own network", () => {
    const onChange = vi.fn();
    renderSection([networkNotify(), libera], onChange);

    const liberaGroup = screen.getByRole("radiogroup", {
      name: /Libera/u,
    });
    const nothing = Array.from(
      liberaGroup.querySelectorAll<HTMLInputElement>("input[value=nothing]"),
    )[0];
    if (nothing === undefined) throw new Error("no Nothing choice");
    fireEvent.click(nothing);

    expect(onChange).toHaveBeenCalledWith(2, {
      kind: "network_level",
      level: "nothing",
    });
  });

  it("keeps focus on the control while the engine applies a change", () => {
    const [networks, setNetworks] = createSignal([networkNotify()]);
    render(() => (
      <NotifyLevelSection
        notify={{ networks: networks(), onChange: vi.fn() }}
      />
    ));
    const nothing = screen.getByRole("radio", { name: "Nothing" });
    nothing.focus();

    setNetworks([networkNotify({ rules: notifyRules({ level: "nothing" }) })]);

    expect(nothing).toHaveFocus();
    expect(nothing).toBeChecked();
  });

  it("shows a refusal and the save state beside the control", () => {
    const [networks, setNetworks] = createSignal([
      networkNotify({
        refusal: { control: "level", messageKey: "engine.offline" },
      }),
    ]);
    render(() => (
      <NotifyLevelSection
        notify={{ networks: networks(), onChange: vi.fn() }}
      />
    ));
    const group = screen.getByRole("radiogroup");

    expect(screen.getByRole("status")).toHaveTextContent(
      "That command needs a connection.",
    );
    expect(group).toHaveAccessibleDescription(
      "Channels and DMs can override this. That command needs a connection.",
    );

    setNetworks([
      networkNotify({
        rules: notifyRules({ save: { state: "newer_format" } }),
      }),
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Set by a newer weblounge.",
    );

    setNetworks([networkNotify()]);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shortens Mentions & DMs on the phone", () => {
    installTarget("tauri-mobile");
    renderSection([networkNotify()]);

    expect(screen.getByRole("radio", { name: "Mentions" })).toBeVisible();
  });
});

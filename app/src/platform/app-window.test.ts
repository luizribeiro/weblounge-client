import { describe, expect, it, vi } from "vitest";
import { hideAppWindow } from "./app-window";

describe("hideAppWindow", () => {
  it("asks the Mac app's window plugin to hide the calling window", async () => {
    const invoke = vi.fn(() => Promise.resolve(null));

    await hideAppWindow({ __TAURI_INTERNALS__: { invoke } });

    expect(invoke).toHaveBeenCalledWith("plugin:window|hide", undefined);
  });

  it("does nothing in a browser", async () => {
    await expect(
      hideAppWindow({ __TAURI_INTERNALS__: undefined }),
    ).resolves.toBeUndefined();
  });

  it("stays silent when an older wrapper refuses the permission", async () => {
    const invoke = vi.fn(() =>
      Promise.reject(new Error("window.hide not allowed")),
    );

    await expect(
      hideAppWindow({ __TAURI_INTERNALS__: { invoke } }),
    ).resolves.toBeUndefined();
  });
});

import { tauriInvoke } from "./tauri-invoke";

// A wrapper built before the hide permission refuses the call; the window then stays as it was.
export async function hideAppWindow(
  scope: Pick<Window, "__TAURI_INTERNALS__"> = window,
): Promise<void> {
  await tauriInvoke(scope)?.("plugin:window|hide").catch(() => undefined);
}

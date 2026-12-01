import { platformEnvironment } from "./environment";

/**
 * Focuses `target` once the current update has rendered it, except on touch, where moving focus
 * would open or close the on-screen keyboard (design 15).
 */
export function focusUnlessTouch(
  target: () => HTMLElement | undefined,
  options?: FocusOptions,
): void {
  if (platformEnvironment().environment().input === "touch") return;
  queueMicrotask(() => target()?.focus(options));
}

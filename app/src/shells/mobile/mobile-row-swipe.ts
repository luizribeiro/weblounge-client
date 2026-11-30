export const mobileRowActionWidth = 66;
export const mobileRowAxisThreshold = 10;
/** A slow drag this far opens the row, however many actions it reveals. */
export const mobileRowRevealDistance = 60;

/** How far a row slides open: the width of the actions it reveals. */
export function mobileRowRevealWidth(actionCount: number): number {
  return actionCount * mobileRowActionWidth;
}

export type MobileRowSwipeState =
  | { readonly phase: "idle"; readonly revealed: boolean }
  | {
      readonly phase: "tracking" | "dragging";
      readonly startX: number;
      readonly startY: number;
      readonly startOffset: number;
      readonly offset: number;
      readonly width: number;
    }
  | { readonly phase: "cancelled"; readonly revealed: boolean };

export type MobileRowSwipeRelease = "reveal" | "reset" | "tap";

export function beginMobileRowSwipe(
  x: number,
  y: number,
  revealed: boolean,
  width: number,
): MobileRowSwipeState {
  const startOffset = revealed ? width : 0;
  return {
    phase: "tracking",
    startX: x,
    startY: y,
    startOffset,
    offset: startOffset,
    width,
  };
}

export function moveMobileRowSwipe(
  state: MobileRowSwipeState,
  x: number,
  y: number,
): MobileRowSwipeState {
  if (state.phase !== "tracking" && state.phase !== "dragging") return state;
  const deltaX = x - state.startX;
  const deltaY = y - state.startY;
  if (state.phase === "tracking") {
    if (
      Math.abs(deltaX) < mobileRowAxisThreshold &&
      Math.abs(deltaY) < mobileRowAxisThreshold
    )
      return state;
    if (
      Math.abs(deltaY) >= Math.abs(deltaX) ||
      (state.startOffset === 0 && deltaX > 0)
    )
      return { phase: "cancelled", revealed: state.startOffset > 0 };
  }
  return {
    ...state,
    phase: "dragging",
    offset: clamp(state.startOffset - deltaX, 0, state.width),
  };
}

export function releaseMobileRowSwipe(
  state: MobileRowSwipeState,
  releaseVelocityX = 0,
): MobileRowSwipeRelease {
  if (state.phase === "idle" || state.phase === "cancelled") return "reset";
  if (state.phase === "tracking") return "tap";
  if (releaseVelocityX <= -0.25 || state.offset >= mobileRowRevealDistance)
    return "reveal";
  return "reset";
}

export function cancelledMobileRowSwipe(
  state: MobileRowSwipeState,
): "reveal" | "reset" {
  if (
    (state.phase === "tracking" || state.phase === "dragging") &&
    state.startOffset > 0
  )
    return "reveal";
  return "reset";
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

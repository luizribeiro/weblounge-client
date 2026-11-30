import type { MobileSettingsPage } from "../../features/settings/MobileSettings";
import { panCommits } from "../../ui/horizontal-pan";
import type { NotifyTarget } from "./notify-picker";

export type MobileScreen =
  | { readonly kind: "chats" }
  | { readonly kind: "chat"; readonly bufferId: number }
  | { readonly kind: "settings"; readonly page: MobileSettingsPage }
  | { readonly kind: "notify"; readonly target: NotifyTarget };

export interface MobileTransition {
  readonly direction: "push" | "pop";
  readonly from: MobileScreen;
  readonly to: MobileScreen;
  readonly duration: 230 | 280;
}

export interface MobileStack {
  readonly active: MobileScreen;
  readonly back: readonly MobileScreen[];
  readonly transition?: MobileTransition | undefined;
}

export function createMobileStack(): MobileStack {
  return { active: { kind: "chats" }, back: [] };
}

export function pushChat(
  state: MobileStack,
  bufferId: number,
  reducedMotion: boolean,
  preserveCurrent = false,
): MobileStack {
  const to = { kind: "chat", bufferId } as const;
  const back =
    state.active.kind === "chats"
      ? [state.active]
      : preserveCurrent
        ? [...state.back, state.active]
        : state.back.filter((screen) => !isPage(screen));
  if (reducedMotion) return { active: to, back };
  return {
    active: to,
    back,
    transition: { direction: "push", from: state.active, to, duration: 280 },
  };
}

/** Settings and Notifications pages are left behind when a chat opens over them. */
function isPage(screen: MobileScreen): boolean {
  return screen.kind === "settings" || screen.kind === "notify";
}

export function pushScreen(
  state: MobileStack,
  to: MobileScreen,
  reducedMotion: boolean,
): MobileStack {
  const back = [...state.back, state.active];
  if (reducedMotion) return { active: to, back };
  return {
    active: to,
    back,
    transition: { direction: "push", from: state.active, to, duration: 280 },
  };
}

export function popChat(
  state: MobileStack,
  reducedMotion: boolean,
): MobileStack {
  const to = state.back.at(-1);
  if (to === undefined) return state;
  const back = state.back.slice(0, -1);
  if (reducedMotion) return { active: to, back };
  return {
    active: to,
    back,
    transition: { direction: "pop", from: state.active, to, duration: 230 },
  };
}

export function finishTransition(state: MobileStack): MobileStack {
  return state.transition === undefined
    ? state
    : { active: state.active, back: state.back };
}

export function layeredScreens(
  state: MobileStack,
  swiping: boolean,
): readonly MobileScreen[] {
  const transition = state.transition;
  if (transition !== undefined)
    return transition.direction === "push"
      ? [transition.from, transition.to]
      : [transition.to, transition.from];
  const under = state.back.at(-1);
  return swiping && under !== undefined
    ? [under, state.active]
    : [state.active];
}

export function previousScreen(state: MobileStack): MobileScreen {
  return state.back.at(-1) ?? { kind: "chats" };
}

export function swipeBackCompletes(
  claimDistance: number,
  width: number,
  releaseVelocity: number,
): boolean {
  return panCommits(claimDistance, width, releaseVelocity, 0.5, 0.25);
}

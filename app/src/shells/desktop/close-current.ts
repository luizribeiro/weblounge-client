import type { ActionEntry } from "../../actions/action-registry";
import type { BufferProjection } from "../../engine/protocol";

type ClosableBuffer = Pick<BufferProjection, "id" | "kind" | "title">;

export type CloseCurrentStep<Buffer extends ClosableBuffer> =
  | { readonly kind: "dismiss-settings" }
  | { readonly kind: "dismiss-switcher" }
  | { readonly kind: "ignore" }
  | { readonly kind: "close-direct"; readonly buffer: Buffer }
  | {
      readonly kind: "leave-channel";
      readonly buffer: Buffer;
      readonly leave: ActionEntry;
    }
  | { readonly kind: "hide-window" };

export interface CloseCurrentState<Buffer extends ClosableBuffer> {
  readonly settingsOpen: boolean;
  readonly switcherOpen: boolean;
  readonly otherModalOpen: boolean;
  readonly buffer: Buffer | undefined;
  readonly leave: ActionEntry | undefined;
}

export function closeCurrentStep<Buffer extends ClosableBuffer>(
  state: CloseCurrentState<Buffer>,
): CloseCurrentStep<Buffer> {
  if (state.settingsOpen) return { kind: "dismiss-settings" };
  if (state.switcherOpen) return { kind: "dismiss-switcher" };
  if (state.otherModalOpen) return { kind: "ignore" };
  const { buffer, leave } = state;
  if (buffer?.kind === "direct") return { kind: "close-direct", buffer };
  if (buffer?.kind === "channel" && leave !== undefined)
    return { kind: "leave-channel", buffer, leave };
  return { kind: "hide-window" };
}

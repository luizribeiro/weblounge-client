import { createSignal, type JSX, Show } from "solid-js";
import type { ActionEntry } from "../../actions/action-registry";
import type { BufferProjection } from "../../engine/protocol";
import { ActionConfirmation } from "../../features/sidebar/ActionConfirmation";
import { hideAppWindow } from "../../platform/app-window";
import { returnFocus } from "../../ui/focus-return";
import { type CloseCurrentState, closeCurrentStep } from "./close-current";

export interface CloseCurrentHost {
  readonly state: () => CloseCurrentState<BufferProjection>;
  readonly closeSettings: () => void;
  readonly closeSwitcher: () => void;
  readonly closeDirect: (buffer: BufferProjection) => Promise<boolean>;
  readonly leave: (buffer: BufferProjection) => Promise<boolean>;
  readonly rowAfter: (bufferId: number) => number | undefined;
  readonly showBuffer: (bufferId: number) => void;
  readonly focusComposer: () => void;
}

interface PendingLeave {
  readonly buffer: BufferProjection;
  readonly leave: ActionEntry;
  readonly invoker: Element | null;
}

export interface CloseCurrent {
  readonly run: () => void;
  readonly confirmation: () => JSX.Element;
}

export function createCloseCurrent(host: CloseCurrentHost): CloseCurrent {
  const [pending, setPending] = createSignal<PendingLeave>();
  const restoreFocus = (invoker: Element | null) =>
    queueMicrotask(() => {
      if (!returnFocus(invoker)) host.focusComposer();
    });
  const confirmLeave = async ({ buffer, invoker }: PendingLeave) => {
    setPending(undefined);
    const next = host.rowAfter(buffer.id);
    if (!(await host.leave(buffer))) return restoreFocus(invoker);
    if (next === undefined) return;
    host.showBuffer(next);
    host.focusComposer();
  };
  const run = () => {
    const step = closeCurrentStep(host.state());
    switch (step.kind) {
      case "dismiss-settings":
        return host.closeSettings();
      case "dismiss-switcher":
        return host.closeSwitcher();
      case "ignore":
        return;
      case "close-direct":
        return void host.closeDirect(step.buffer).then((closed) => {
          if (closed) host.focusComposer();
        });
      case "leave-channel":
        return setPending({
          buffer: step.buffer,
          leave: step.leave,
          invoker: document.activeElement,
        });
      case "hide-window":
        return void hideAppWindow();
    }
  };
  const confirmation = () => (
    <Show when={pending()} keyed>
      {(leaving) => (
        <ActionConfirmation
          entry={leaving.leave}
          title={leaving.buffer.title}
          onCancel={() => {
            setPending(undefined);
            restoreFocus(leaving.invoker);
          }}
          onConfirm={() => void confirmLeave(leaving)}
        />
      )}
    </Show>
  );
  return { run, confirmation };
}

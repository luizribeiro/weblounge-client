import { createSignal } from "solid-js";
import { ContextMenu, type ContextMenuSection } from "../../ui/ContextMenu";
import type { ContextMenuRequest } from "../../ui/context-menu";
import { NotifyStateIcon } from "./NotifyStateIcon";
import { bellLabel, type NotifyState } from "./notify-presentation";

interface NotifyBellProps {
  readonly state: NotifyState;
  readonly menuLabel: string;
  readonly sections: () => readonly ContextMenuSection[];
  readonly class?: string | undefined;
}

const MENU_GAP = 4;

/** A conversation's notification state, opening its notification choices. */
export function NotifyBell(props: NotifyBellProps) {
  const [request, setRequest] = createSignal<ContextMenuRequest>();
  // Pressing the bell while its menu is open dismisses the menu as an outside press first.
  let openWhenPressed = false;
  const open = (invoker: HTMLElement) => {
    const bounds = invoker.getBoundingClientRect();
    setRequest({
      align: "end",
      invoker,
      x: bounds.right,
      y: bounds.bottom + MENU_GAP,
    });
  };
  return (
    <>
      <button
        aria-expanded={request() !== undefined}
        aria-haspopup="menu"
        aria-label={bellLabel(props.state)}
        class={props.class}
        data-notify-bell={props.state}
        onClick={(event) => {
          if (openWhenPressed) openWhenPressed = false;
          else open(event.currentTarget);
        }}
        onPointerDown={() => {
          openWhenPressed = request() !== undefined;
        }}
        title={bellLabel(props.state)}
        type="button"
      >
        <NotifyStateIcon state={props.state} />
      </button>
      <ContextMenu
        label={props.menuLabel}
        onDismiss={() => setRequest(undefined)}
        request={request()}
        sections={props.sections()}
      />
    </>
  );
}

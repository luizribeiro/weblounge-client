import {
  type Component,
  createEffect,
  createUniqueId,
  Index,
  onCleanup,
  Show,
} from "solid-js";
import styles from "./ContextMenu.module.css";
import type { ContextMenuRequest } from "./context-menu";
import { returnFocus } from "./focus-return";
import { followAnchor } from "./follow-anchor";
import { CheckIcon } from "./icons/CheckIcon";
import { onPointerDownOutside } from "./outside-pointer";

export interface ContextMenuItem {
  readonly id: string;
  readonly label: string;
  readonly onSelect: () => void;
  /** Makes the item one of its section's choices, shown checked when it is the current one. */
  readonly checked?: boolean | undefined;
  /** Shown after the label, quieter. */
  readonly detail?: string | undefined;
  readonly Icon?: MenuIcon | undefined;
}

type MenuIcon = Component<{ readonly class?: string | undefined }>;

/** Items that belong together, separated from the menu's other sections by a rule. */
export interface ContextMenuSection {
  readonly id: string;
  readonly items: readonly ContextMenuItem[];
  /** Names the section as a group, shown above its items. */
  readonly label?: string | undefined;
  readonly tone?: "danger" | undefined;
}

interface ContextMenuProps {
  readonly label: string;
  readonly request: ContextMenuRequest | undefined;
  readonly sections: readonly ContextMenuSection[];
  readonly onDismiss: () => void;
}

export function ContextMenu(props: ContextMenuProps) {
  let menu: HTMLDivElement | undefined;

  createEffect(() => {
    const request = props.request;
    if (request === undefined) return;
    const dismissFromKeyboard = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      props.onDismiss();
      request.invoker.focus({ preventScroll: true });
    };
    onPointerDownOutside(
      () => [menu],
      () => props.onDismiss(),
    );
    document.addEventListener("keydown", dismissFromKeyboard, true);
    onCleanup(() =>
      document.removeEventListener("keydown", dismissFromKeyboard, true),
    );
  });

  const dismiss = (restoreFocus: boolean) => {
    const invoker = props.request?.invoker;
    props.onDismiss();
    if (restoreFocus) invoker?.focus({ preventScroll: true });
  };
  const select = (item: ContextMenuItem) => {
    dismiss(true);
    item.onSelect();
  };
  const sections = () =>
    props.sections.filter((section) => section.items.length > 0);
  const items = () => sections().flatMap((section) => section.items);
  const move = (offset: -1 | 1) => {
    const items = menuItems(menu);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(current + offset + items.length) % items.length]?.focus();
  };

  return (
    <Show when={props.request} keyed>
      {(request) => {
        let open = true;
        let stopFollowing = () => {};
        onCleanup(() => {
          open = false;
          stopFollowing();
        });
        return (
          <div
            aria-label={props.label}
            class={styles.menu}
            data-context-menu="true"
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                move(event.key === "ArrowDown" ? 1 : -1);
              } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                const index = menuItems(menu).indexOf(
                  document.activeElement as HTMLButtonElement,
                );
                const item = items()[index];
                if (item !== undefined) select(item);
              }
            }}
            ref={(element) => {
              menu = element;
              // The menu has no size until its items mount, so it is placed once they have.
              queueMicrotask(() => {
                if (!open) return;
                stopFollowing = placeOnInvoker(element, request, () => {
                  props.onDismiss();
                  returnFocus(request.invoker);
                });
                menuItems(element)[0]?.focus();
              });
            }}
            role="menu"
          >
            <Index each={sections()}>
              {(section, index) => (
                <>
                  <Show when={index > 0}>
                    <hr class={styles.separator} />
                  </Show>
                  {menuSection(section, select)}
                </>
              )}
            </Index>
          </div>
        );
      }}
    </Show>
  );
}

/** Places the menu where it was asked for and keeps it there relative to its invoker. */
function placeOnInvoker(
  element: HTMLElement,
  request: ContextMenuRequest,
  lose: () => void,
): () => void {
  const opened = request.invoker.getBoundingClientRect();
  const place = (invoker: DOMRect) => {
    const position = contextMenuPosition(
      {
        align: request.align,
        x: request.x + invoker.left - opened.left,
        y: request.y + invoker.top - opened.top,
      },
      element.getBoundingClientRect(),
      window,
    );
    element.style.setProperty("--wl-context-menu-left", `${position.left}px`);
    element.style.setProperty("--wl-context-menu-top", `${position.top}px`);
  };
  place(opened);
  return followAnchor(request.invoker, place, lose);
}

function menuSection(
  section: () => ContextMenuSection,
  select: (item: ContextMenuItem) => void,
) {
  const items = () => (
    <Index each={section().items}>
      {(item) => menuItem(item, section().tone === "danger", select)}
    </Index>
  );
  return (
    <Show fallback={items()} when={section().label}>
      {(label) => {
        const labelId = createUniqueId();
        return (
          // biome-ignore lint/a11y/useSemanticElements: a menu's groups are role="group"; a fieldset is a form control group
          <div aria-labelledby={labelId} role="group">
            <div aria-hidden="true" class={styles.groupLabel} id={labelId}>
              {label()}
            </div>
            {items()}
          </div>
        );
      }}
    </Show>
  );
}

/** An item keeps its element while the menu's items update, so focus stays where it was. */
function menuItem(
  item: () => ContextMenuItem,
  danger: boolean,
  select: (item: ContextMenuItem) => void,
) {
  const shared = {
    class: `${styles.item} ${danger ? styles.danger : ""}`,
    onClick: () => select(item()),
    tabIndex: -1,
    type: "button",
  } as const;
  const content = () => (
    <>
      <Show when={item().Icon} keyed>
        {(Icon) => <Icon class={styles.icon} />}
      </Show>
      <span class={styles.label}>{item().label}</span>
      <Show when={item().detail}>
        {(detail) => <span class={styles.detail}>{detail()}</span>}
      </Show>
    </>
  );
  return (
    <Show
      fallback={
        <button {...shared} role="menuitem">
          {content()}
        </button>
      }
      when={item().checked !== undefined}
    >
      <button
        {...shared}
        aria-checked={item().checked === true}
        role="menuitemradio"
      >
        <span class={styles.check}>
          <Show when={item().checked}>
            <CheckIcon class={styles.icon} />
          </Show>
        </span>
        {content()}
      </button>
    </Show>
  );
}

function menuItems(menu: HTMLDivElement | undefined): HTMLButtonElement[] {
  return menu === undefined
    ? []
    : [
        ...menu.querySelectorAll<HTMLButtonElement>(
          "[role='menuitem'], [role='menuitemradio']",
        ),
      ];
}

export function contextMenuPosition(
  request: Pick<ContextMenuRequest, "align" | "x" | "y">,
  menu: Pick<DOMRect, "height" | "width">,
  viewport: Pick<Window, "innerHeight" | "innerWidth">,
): { readonly left: number; readonly top: number } {
  const inset = 4;
  const left = request.align === "end" ? request.x - menu.width : request.x;
  return {
    left: Math.max(
      inset,
      Math.min(left, viewport.innerWidth - menu.width - inset),
    ),
    top: Math.max(
      inset,
      Math.min(request.y, viewport.innerHeight - menu.height - inset),
    ),
  };
}

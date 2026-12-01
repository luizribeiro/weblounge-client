import { type JSX, onMount } from "solid-js";
import styles from "./AlertDialog.module.css";
import { isHeldEnter } from "./held-enter";

interface AlertDialogFrameProps {
  readonly label: string;
  readonly message: string;
  readonly explanation: string;
  /** The dialog's controls in Tab order. */
  readonly focusables: () => readonly (HTMLElement | undefined)[];
  /** The action Enter takes unless focus is on another button; it takes focus on open. */
  readonly primary: () => HTMLButtonElement | undefined;
  readonly onDismiss: () => void;
  readonly children: JSX.Element;
}

/** The modal alert shell: scrim, title, explanation, Enter, Escape and a Tab cycle over its controls. */
export function AlertDialogFrame(props: AlertDialogFrameProps) {
  const controls = () =>
    props
      .focusables()
      .filter((element): element is HTMLElement => element !== undefined);
  const cycleFocus = (from: EventTarget | null, backwards: boolean) => {
    const elements = controls();
    const index = elements.findIndex((element) => element === from);
    const step = backwards ? elements.length - 1 : 1;
    const next =
      index < 0 ? (backwards ? elements.length - 1 : 0) : index + step;
    elements[next % elements.length]?.focus();
  };
  const pressedBy = (target: EventTarget | null) =>
    target instanceof HTMLButtonElement ? target : props.primary();
  onMount(() => props.primary()?.focus({ preventScroll: true }));
  return (
    <div class={styles.backdrop}>
      <div
        aria-label={props.label}
        aria-modal="true"
        class={styles.dialog}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            props.onDismiss();
          } else if (isHeldEnter(event)) {
            event.preventDefault();
          } else if (event.key === "Enter") {
            event.preventDefault();
            pressedBy(event.target)?.click();
          } else if (event.key === "Tab") {
            event.preventDefault();
            cycleFocus(event.target, event.shiftKey);
          }
        }}
        role="alertdialog"
      >
        <h2>{props.message}</h2>
        <p>{props.explanation}</p>
        {props.children}
      </div>
    </div>
  );
}

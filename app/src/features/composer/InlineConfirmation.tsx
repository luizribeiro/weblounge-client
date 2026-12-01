import { onMount } from "solid-js";
import { platformEnvironment } from "../../platform/environment";
import { t } from "../../strings";
import { isHeldEnter } from "../../ui/held-enter";
import styles from "../conversation/SimpleComposer.module.css";

interface InlineConfirmationProps {
  readonly label: string;
  readonly message: string;
  readonly action: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * A confirmation above the composer. It opens with focus on its action, except on touch, where its
 * buttons never take focus from the composer (design 15).
 */
export function InlineConfirmation(props: InlineConfirmationProps) {
  let confirm: HTMLButtonElement | undefined;
  onMount(() => {
    if (platformEnvironment().environment().input !== "touch") confirm?.focus();
  });
  return (
    <div
      aria-label={props.label}
      class={styles.confirmation}
      onKeyDown={(event) => {
        if (isHeldEnter(event)) event.preventDefault();
        if (event.key !== "Escape") return;
        event.stopPropagation();
        props.onCancel();
      }}
      role="alertdialog"
    >
      <span>{props.message}</span>
      {/* Mousedown, not pointerdown: WebKit drops a touch tap's click when its pointerdown is prevented. */}
      <button
        class={styles.confirm}
        onClick={() => props.onConfirm()}
        onMouseDown={(event) => event.preventDefault()}
        ref={confirm}
        type="button"
      >
        {props.action}
      </button>
      <button
        class={styles.cancel}
        onClick={() => props.onCancel()}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        {t("common.cancel")}
      </button>
    </div>
  );
}

import { Show } from "solid-js";
import type { NotifyException } from "../../engine/generated/NotifyException";
import { t } from "../../strings";
import styles from "./NotifySettings.module.css";
import { exceptionName, exceptionValue } from "./notify-settings";

interface NotifyExceptionRowProps {
  readonly exception: NotifyException;
  /** Shown only when exceptions from several networks share the list. */
  readonly network: string | undefined;
  readonly onReset: () => void;
}

export function NotifyExceptionRow(props: NotifyExceptionRowProps) {
  const name = () => exceptionName(props.exception);
  return (
    <li class={styles.exception}>
      <span class={styles.name}>
        {name()}
        <Show when={props.network}>
          {(network) => <span class={styles.network}>{network()}</span>}
        </Show>
      </span>
      <span class={styles.value}>{exceptionValue(props.exception)}</span>
      <button
        aria-label={t("settings.notify.reset.label", { conversation: name() })}
        class={styles.reset}
        onClick={() => props.onReset()}
        type="button"
      >
        {t("settings.notify.reset")}
      </button>
    </li>
  );
}

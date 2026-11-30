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
  /** Opens the conversation's Notifications page, where Default and unmuting reset it. */
  readonly onOpen?: (() => void) | undefined;
}

export function NotifyExceptionRow(props: NotifyExceptionRowProps) {
  const name = () => exceptionName(props.exception);
  const details = () => (
    <>
      <span class={styles.name}>
        {name()}
        <Show when={props.network}>
          {(network) => <span class={styles.network}>{network()}</span>}
        </Show>
      </span>
      <Show when={props.onOpen}> </Show>
      <span class={styles.value}>
        {exceptionValue(props.exception)}
        <Show when={props.onOpen}>
          <span aria-hidden="true"> ›</span>
        </Show>
      </span>
    </>
  );
  return (
    <li class={styles.exception}>
      <Show
        fallback={
          <>
            {details()}
            <button
              aria-label={t("settings.notify.reset.label", {
                conversation: name(),
              })}
              class={styles.reset}
              onClick={() => props.onReset()}
              type="button"
            >
              {t("settings.notify.reset")}
            </button>
          </>
        }
        when={props.onOpen}
      >
        {(open) => (
          <button class={styles.open} onClick={() => open()()} type="button">
            {details()}
          </button>
        )}
      </Show>
    </li>
  );
}

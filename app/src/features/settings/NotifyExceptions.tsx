import { createEffect, createUniqueId, Index, on, Show } from "solid-js";
import { t } from "../../strings";
import { NotifyExceptionRow } from "./NotifyExceptionRow";
import styles from "./NotifySettings.module.css";
import {
  exceptionRows,
  type NotifyExceptionRow as NotifyExceptionRowData,
  type NotifySettings,
  refusalNote,
} from "./notify-settings";
import { SettingStatus } from "./SettingStatus";
import headingStyles from "./SettingsHeading.module.css";

function focusWasLost(): boolean {
  return (
    document.activeElement === null || document.activeElement === document.body
  );
}

/** Resetting the last exception removes the list under the focused button. */
function focusChosenLevel(pane: HTMLElement | undefined): void {
  pane?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
}

/** Rows are kept by position, so Reset's focus moves to the exception that takes its place. */
export function NotifyExceptions(props: {
  readonly notify: NotifySettings;
  readonly onOpen?: ((row: NotifyExceptionRowData) => void) | undefined;
}) {
  const titleId = createUniqueId();
  const noteId = createUniqueId();
  const rows = () => exceptionRows(props.notify.networks);
  let list: HTMLUListElement | undefined;
  let pane: HTMLElement | undefined;
  createEffect(
    on(
      () => rows().length,
      (count) => {
        if (count > 0) pane = list?.parentElement ?? pane;
        else if (focusWasLost()) focusChosenLevel(pane);
      },
    ),
  );
  const note = () =>
    props.notify.networks
      .map(({ refusal }) => refusalNote(refusal, "exceptions"))
      .find((found) => found !== undefined);
  return (
    <Show when={rows().length > 0}>
      <h3 class={`${headingStyles.section} ${styles.heading}`}>
        <span id={titleId}>{t("settings.notify.exceptions")}</span>{" "}
        <span class={styles.aside}>{rows().length}</span>
      </h3>
      <ul
        aria-describedby={note() === undefined ? undefined : noteId}
        aria-labelledby={titleId}
        class={styles.exceptions}
        ref={list}
      >
        <Index each={rows()}>
          {(row) => (
            <NotifyExceptionRow
              exception={row().exception}
              network={row().network}
              onOpen={
                props.onOpen === undefined
                  ? undefined
                  : () => props.onOpen?.(row())
              }
              onReset={() =>
                props.notify.onChange(row().networkId, {
                  kind: "reset",
                  conversation: row().exception.conversation,
                })
              }
            />
          )}
        </Index>
      </ul>
      <SettingStatus id={noteId} note={note()} />
    </Show>
  );
}

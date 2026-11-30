import { Show } from "solid-js";
import styles from "./SettingRow.module.css";

/** A full-width status row under the control's row, such as why the control can't be used. */
export interface SettingNote {
  readonly text: string;
  readonly tone: "neutral" | "error";
  readonly action?:
    | { readonly label: string; readonly run: () => void }
    | undefined;
}

/** The live region stays mounted so a note that appears is announced. */
export function SettingStatus(props: {
  readonly id: string;
  readonly note: SettingNote | undefined;
}) {
  return (
    <div role="status">
      <Show when={props.note} keyed>
        {(note) => (
          <div class={styles.status} data-setting-status="true">
            <span class={styles.statusText} data-tone={note.tone} id={props.id}>
              {note.text}
            </span>
            <Show when={note.action} keyed>
              {(action) => (
                <button
                  class={styles.noteAction}
                  onClick={() => action.run()}
                  type="button"
                >
                  {action.label}
                </button>
              )}
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}

import { createUniqueId, type JSX } from "solid-js";
import styles from "./SettingRow.module.css";
import { type SettingNote, SettingStatus } from "./SettingStatus";

export interface SettingControlIds {
  readonly labelledBy: string;
  readonly describedBy: string;
}

interface SettingRowProps {
  readonly label: string;
  readonly description: string;
  readonly control: "action" | "choice" | "switch";
  readonly note?: SettingNote | undefined;
  readonly children: (ids: SettingControlIds) => JSX.Element;
}

export function SettingRow(props: SettingRowProps) {
  const labelledBy = createUniqueId();
  const descriptionId = createUniqueId();
  const noteId = createUniqueId();
  const ids: SettingControlIds = {
    labelledBy,
    get describedBy() {
      return props.note === undefined
        ? descriptionId
        : `${descriptionId} ${noteId}`;
    },
  };
  return (
    <>
      <div
        class={styles.row}
        data-control={props.control}
        data-has-status={props.note !== undefined}
      >
        <div class={styles.text}>
          <span class={styles.label} id={labelledBy}>
            {props.label}
          </span>
          <span class={styles.description} id={descriptionId}>
            {props.description}
          </span>
        </div>
        {props.children(ids)}
      </div>
      <SettingStatus id={noteId} note={props.note} />
    </>
  );
}

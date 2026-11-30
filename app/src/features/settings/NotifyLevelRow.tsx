import { createUniqueId, Show } from "solid-js";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import { NOTIFY_LEVELS, networkLevelLabel } from "../../notify/notify-levels";
import { platformEnvironment } from "../../platform/environment";
import { t } from "../../strings";
import {
  controlNote,
  type NetworkNotify,
  networkLevel,
} from "./notify-settings";
import { SegmentedChoice } from "./SegmentedChoice";
import rowStyles from "./SettingRow.module.css";
import { SettingStatus } from "./SettingStatus";

interface NotifyLevelRowProps {
  readonly network: NetworkNotify;
  /** The section heading's id, which names the control. */
  readonly titleId: string;
  /** Shown only when several networks each have a control. */
  readonly label: string | undefined;
  readonly onChange: (level: NotifyLevel) => void;
}

export function NotifyLevelRow(props: NotifyLevelRowProps) {
  const labelId = createUniqueId();
  const descriptionId = createUniqueId();
  const noteId = createUniqueId();
  const note = () => controlNote(props.network, "level");
  const phone = () => platformEnvironment().environment().shell === "mobile";
  return (
    <>
      <div
        class={rowStyles.row}
        data-control="stack"
        data-has-status={note() !== undefined}
      >
        <Show when={props.label}>
          {(label) => (
            <span class={rowStyles.label} id={labelId}>
              {label()}
            </span>
          )}
        </Show>
        <SegmentedChoice
          describedBy={
            note() === undefined ? descriptionId : `${descriptionId} ${noteId}`
          }
          label={(level) => networkLevelLabel(level, phone())}
          labelledBy={
            props.label === undefined
              ? props.titleId
              : `${props.titleId} ${labelId}`
          }
          onChange={props.onChange}
          stretch
          value={networkLevel(props.network.rules)}
          values={NOTIFY_LEVELS}
        />
        <span class={rowStyles.description} id={descriptionId}>
          {t(
            props.network.rules.source === "device"
              ? "settings.notify.description.device"
              : "settings.notify.description",
          )}
        </span>
      </div>
      <SettingStatus id={noteId} note={note()} />
    </>
  );
}

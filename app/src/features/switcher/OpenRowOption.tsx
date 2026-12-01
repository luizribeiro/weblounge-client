import { Show } from "solid-js";
import type { OpenRow } from "../../engine/generated/OpenRow";
import { Line } from "../../ui/Line";
import { BufferPrefix } from "../sidebar/BufferPrefix";
import { OmnibarRow } from "./OmnibarRow";
import styles from "./OpenRowOption.module.css";
import { openRowView } from "./open-row";

interface OpenRowOptionProps {
  readonly id: string;
  readonly row: OpenRow;
  readonly selected: boolean;
  readonly onClick: () => void;
}

export function OpenRowOption(props: OpenRowOptionProps) {
  const view = () => openRowView(props.row);
  return (
    <OmnibarRow
      aria-label={view().label}
      aria-selected={props.selected}
      data-open-row={props.row.type}
      id={props.id}
      label={view().name}
      leading={<BufferPrefix buffer={view().prefix} />}
      onClick={() => props.onClick()}
      suffix={view().suffix}
      trailing={
        <Show when={view().users !== undefined}>
          <Line class={styles.users}>{view().users}</Line>
        </Show>
      }
    />
  );
}

import { Show } from "solid-js";
import styles from "./MobilePageHeader.module.css";

interface MobilePageHeaderProps {
  readonly backLabel: string;
  readonly onBack: () => void;
  readonly title: string;
  readonly titleId: string;
  /** What the page is about, under its title. */
  readonly subtitle?: string | undefined;
}

/** A pushed phone page's bar: Back, then the page's title. */
export function MobilePageHeader(props: MobilePageHeaderProps) {
  return (
    <header class={styles.header}>
      <button
        aria-label={props.backLabel}
        class={styles.back}
        onClick={() => props.onBack()}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <hgroup class={styles.titles}>
        <h1 id={props.titleId}>{props.title}</h1>
        <Show when={props.subtitle}>
          {(subtitle) => <p class={styles.subtitle}>{subtitle()}</p>}
        </Show>
      </hgroup>
    </header>
  );
}

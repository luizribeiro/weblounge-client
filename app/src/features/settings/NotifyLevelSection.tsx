import { createUniqueId, Index, Show } from "solid-js";
import type { NotifySource } from "../../engine/generated/NotifySource";
import { t } from "../../strings";
import { NotifyLevelRow } from "./NotifyLevelRow";
import styles from "./NotifySettings.module.css";
import {
  type NetworkNotify,
  type NotifySettings,
  sharedSource,
  sourceLabel,
} from "./notify-settings";
import headingStyles from "./SettingsHeading.module.css";

function networkName(
  network: NetworkNotify,
  shared: NotifySource | undefined,
): string {
  return shared === undefined
    ? t("settings.notify.network_source", {
        network: network.label,
        source: sourceLabel(network.rules.source),
      })
    : network.label;
}

export function NotifyLevelSection(props: { readonly notify: NotifySettings }) {
  const titleId = createUniqueId();
  const shared = () => sharedSource(props.notify.networks);
  const labelled = () => props.notify.networks.length > 1;
  return (
    <>
      <h3 class={`${headingStyles.section} ${styles.heading}`}>
        <span id={titleId}>{t("settings.notify")}</span>{" "}
        <Show when={shared()}>
          {(source) => (
            <span class={styles.aside}>{sourceLabel(source())}</span>
          )}
        </Show>
      </h3>
      <Index each={props.notify.networks}>
        {(network) => (
          <NotifyLevelRow
            label={labelled() ? networkName(network(), shared()) : undefined}
            network={network()}
            onChange={(level) =>
              props.notify.onChange(network().networkId, {
                kind: "network_level",
                level,
              })
            }
            titleId={titleId}
          />
        )}
      </Index>
    </>
  );
}

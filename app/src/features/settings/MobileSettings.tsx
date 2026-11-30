import { createUniqueId, For, Show } from "solid-js";
import type { AppSettings } from "../../engine/generated/AppSettings";
import type { SettingChange } from "../../engine/generated/SettingChange";
import { t } from "../../strings";
import { MobilePageHeader } from "../../ui/MobilePageHeader";
import styles from "./MobileSettings.module.css";
import type { NotifyExceptionRow, NotifySettings } from "./notify-settings";
import type { NotificationSwitch } from "./push-settings";
import { SettingsRootRow } from "./SettingsRootRow";
import type { AccountControls } from "./settings-page-props";
import {
  type SettingsSectionId,
  shownSettingsSection,
  shownSettingsSections,
} from "./settings-sections";

export type MobileSettingsPage = "root" | SettingsSectionId;

interface MobileSettingsProps {
  readonly page: MobileSettingsPage;
  readonly settings: AppSettings | undefined;
  readonly onChange: (change: SettingChange) => void;
  readonly notifications?: NotificationSwitch | undefined;
  readonly notify?: NotifySettings | undefined;
  readonly account?: AccountControls | undefined;
  readonly onBack: () => void;
  readonly onOpenPage: (page: MobileSettingsPage) => void;
  readonly onOpenNotifyException?:
    | ((row: NotifyExceptionRow) => void)
    | undefined;
}

export function MobileSettings(props: MobileSettingsProps) {
  const titleId = createUniqueId();
  const section = () =>
    props.page === "root" ? undefined : shownSettingsSection(props.page, props);
  return (
    <section
      aria-labelledby={titleId}
      class={styles.settings}
      data-mobile-settings={props.page}
    >
      <MobilePageHeader
        backLabel={
          props.page === "root"
            ? t("mobile.back_to_chats")
            : t("settings.back_to_settings")
        }
        onBack={props.onBack}
        title={t(section()?.label ?? "action.settings")}
        titleId={titleId}
      />
      <div class={styles.scroll} data-settings-layout="phone">
        <Show
          fallback={
            <For each={shownSettingsSections(props)}>
              {(root) => (
                <SettingsRootRow
                  host={props}
                  onOpen={() => props.onOpenPage(root.id)}
                  section={root}
                  settings={props.settings}
                />
              )}
            </For>
          }
          keyed
          when={section()}
        >
          {(page) => (
            <page.Page
              account={props.account}
              onChange={props.onChange}
              notifications={props.notifications}
              notify={props.notify}
              onOpenNotifyException={props.onOpenNotifyException}
              settings={props.settings}
            />
          )}
        </Show>
      </div>
    </section>
  );
}

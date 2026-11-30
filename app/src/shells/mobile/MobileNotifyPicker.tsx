import { createMemo, createUniqueId, For, Show } from "solid-js";
import type { NotifyLevel } from "../../engine/generated/NotifyLevel";
import type { BufferProjection } from "../../engine/protocol";
import {
  controlNote,
  type NotifySettings,
} from "../../features/settings/notify-settings";
import { SettingStatus } from "../../features/settings/SettingStatus";
import { SettingSwitch } from "../../features/settings/SettingSwitch";
import headingStyles from "../../features/settings/SettingsHeading.module.css";
import { networkLevelLabel } from "../../notify/notify-levels";
import { t } from "../../strings";
import { CheckIcon } from "../../ui/icons/CheckIcon";
import { MobilePageHeader } from "../../ui/MobilePageHeader";
import styles from "./MobileNotifyPicker.module.css";
import { notifyChoiceLabel } from "./mobile-notify";
import {
  type NotifyPick,
  type NotifySubject,
  type NotifyTarget,
  notifySubject,
  pickChange,
} from "./notify-picker";

interface MobileNotifyPickerProps {
  readonly target: NotifyTarget;
  readonly buffers: readonly BufferProjection[];
  readonly notify: NotifySettings | undefined;
  readonly onBack: () => void;
}

const levelChoices: readonly (NotifyLevel | null)[] = [
  null,
  "every",
  "mentions",
  "nothing",
];

/** A conversation's Notifications page: its level (a channel's only) and its mute. */
export function MobileNotifyPicker(props: MobileNotifyPickerProps) {
  const titleId = createUniqueId();
  const choicesId = createUniqueId();
  const muteId = createUniqueId();
  const muteDetailId = createUniqueId();
  const noteId = createUniqueId();
  const networks = () => props.notify?.networks ?? [];
  const subject = createMemo(() =>
    notifySubject(props.target, props.buffers, networks()),
  );
  const note = () => {
    const shown = subject();
    const network = networks().find(
      ({ networkId }) => networkId === shown?.networkId,
    );
    return network === undefined
      ? undefined
      : controlNote(network, "exceptions");
  };
  const unavailable = (shown: NotifySubject, pick: NotifyPick) =>
    pickChange(shown, pick) === undefined;
  const choose = (shown: NotifySubject, pick: NotifyPick) => {
    const change = pickChange(shown, pick);
    if (change !== undefined)
      void props.notify?.onChange(shown.networkId, change);
  };
  const detailId = (level: NotifyLevel | null) =>
    `${choicesId}-${level ?? "default"}`;
  const levelDetail = (shown: NotifySubject, level: NotifyLevel | null) => {
    if (level === null)
      return t("mobile.notify.default_detail", {
        level: networkLevelLabel(shown.networkLevel),
      });
    if (level === "mentions") return t("mobile.notify.mentions_detail");
    if (level === "nothing") return t("mobile.notify.nothing_detail");
    return undefined;
  };
  return (
    <section
      aria-labelledby={titleId}
      class={styles.page}
      data-mobile-notify="true"
    >
      <MobilePageHeader
        backLabel={t("mobile.back")}
        onBack={props.onBack}
        subtitle={subject()?.title}
        title={t("settings.notifications")}
        titleId={titleId}
      />
      <Show when={subject()}>
        {(shown) => (
          <div class={styles.scroll}>
            <Show when={shown().kind === "channel"}>
              <div
                aria-labelledby={choicesId}
                class={styles.choices}
                role="radiogroup"
              >
                <span class="visually-hidden" id={choicesId}>
                  {t("notify.bell_group", { title: shown().title })}
                </span>
                <For each={levelChoices}>
                  {(level) => (
                    <label class={styles.choice}>
                      <input
                        aria-describedby={
                          levelDetail(shown(), level) === undefined
                            ? undefined
                            : detailId(level)
                        }
                        aria-label={notifyChoiceLabel(level)}
                        checked={shown().level === level}
                        class="visually-hidden"
                        disabled={
                          shown().level !== level &&
                          unavailable(shown(), { kind: "level", level })
                        }
                        name={choicesId}
                        onChange={() =>
                          choose(shown(), { kind: "level", level })
                        }
                        type="radio"
                      />
                      <CheckIcon class={styles.check} />
                      <span class={styles.text}>
                        {notifyChoiceLabel(level)}
                        <Show when={levelDetail(shown(), level)}>
                          {(detail) => (
                            <small id={detailId(level)}>{detail()}</small>
                          )}
                        </Show>
                      </span>
                    </label>
                  )}
                </For>
              </div>
              <h2 class={`${headingStyles.section} ${styles.section}`}>
                {t("notify.mute")}
              </h2>
            </Show>
            <div class={styles.mute}>
              <span class={styles.text}>
                <span id={muteId}>
                  {t("action.mute.menu", { title: shown().title })}
                </span>
                <small id={muteDetailId}>
                  {shown().kind === "channel"
                    ? t("mobile.notify.mute_detail.channel")
                    : t("mobile.notify.mute_detail.direct")}
                </small>
              </span>
              <SettingSwitch
                checked={shown().muted}
                describedBy={muteDetailId}
                disabled={unavailable(shown(), {
                  kind: "mute",
                  muted: !shown().muted,
                })}
                labelledBy={muteId}
                onChange={(muted) => choose(shown(), { kind: "mute", muted })}
              />
            </div>
            <p class={styles.note}>
              {t(`mobile.notify.source.${shown().source}`)}
            </p>
            <Show when={shown().bufferId === undefined}>
              <p class={styles.note}>
                {t("mobile.notify.closed", { title: shown().title })}
              </p>
            </Show>
            <div class={styles.status}>
              <SettingStatus id={noteId} note={note()} />
            </div>
          </div>
        )}
      </Show>
    </section>
  );
}

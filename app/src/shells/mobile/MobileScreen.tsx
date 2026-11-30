import { type Accessor, createEffect, on } from "solid-js";
import type { SettingChange } from "../../engine/generated/SettingChange";
import type { Settings } from "../../engine/generated/Settings";
import type {
  BufferProjection,
  CommandSpec,
  CompletionResult,
  HistoryDirection,
  HistoryState,
  MembershipProjection,
  MessageProjection,
  NetworkProjection,
  TypingProjection,
} from "../../engine/protocol";
import type { TimelineView } from "../../engine/timeline-store";
import type { ReplyDrafts } from "../../features/composer/reply-drafts";
import type { ToggleBufferReaction } from "../../features/conversation/reaction-target";
import type { RedactBufferMessage } from "../../features/conversation/redact-target";
import type { NotificationPromptControls } from "../../features/notifications/NotificationPrompt";
import {
  MobileSettings,
  type MobileSettingsPage,
} from "../../features/settings/MobileSettings";
import type { NotifySettings } from "../../features/settings/notify-settings";
import type { NotificationSwitch } from "../../features/settings/push-settings";
import type { AccountControls } from "../../features/settings/settings-page-props";
import type { NetworkUploads } from "../../features/uploads/types";
import { movingTransform } from "../../ui/transform-motion";
import type { SendText } from "../send-text";
import { MobileChatList } from "./MobileChatList";
import { MobileConversation } from "./MobileConversation";
import { MobileNotifyPicker } from "./MobileNotifyPicker";
import styles from "./MobileShell.module.css";
import type { ChatFilter } from "./mobile-chats";
import type { MobileScreen as Screen } from "./mobile-navigation";
import type { NotifyTarget } from "./notify-picker";
import {
  type PushMotion,
  pushOffset,
  settlesByTransition,
} from "./push-motion";

export interface MobileShellData extends NotificationPromptControls {
  readonly foreground?: boolean | undefined;
  readonly uploadsFor?:
    | ((network: NetworkProjection) => NetworkUploads | undefined)
    | undefined;
  readonly foregroundExitEpoch?: number | undefined;
  readonly networks: readonly NetworkProjection[];
  readonly buffers: readonly BufferProjection[];
  readonly commandSpecs?: readonly CommandSpec[] | undefined;
  readonly composerNotice: string | undefined;
  readonly messageFailureNotices?: ReadonlyMap<number, string> | undefined;
  readonly completion: CompletionResult | undefined;
  readonly messages: ReadonlyMap<number, readonly MessageProjection[]>;
  readonly timelines?: ReadonlyMap<number, TimelineView> | undefined;
  readonly memberships: ReadonlyMap<number, readonly MembershipProjection[]>;
  readonly historyStates?: ReadonlyMap<number, HistoryState> | undefined;
  readonly typers?:
    | ReadonlyMap<number, readonly TypingProjection[]>
    | undefined;
  readonly onLoadHistory: (
    bufferId: number,
    direction: HistoryDirection,
  ) => void;
  readonly onMarkRead: (bufferId: number, through: number) => void;
  readonly onRetryNetwork?: ((networkId: number) => void) | undefined;
  readonly onOpenMembers?: ((bufferId: number) => void) | undefined;
  readonly onOpenDirect?:
    | ((networkId: number, nick: string) => void)
    | undefined;
  readonly onDeferDirectIdentity?: ((bufferId: number) => void) | undefined;
  readonly onTrustDirectIdentity?: ((bufferId: number) => void) | undefined;
  readonly onRequestCompletion: (
    bufferId: number,
    input: string,
    cursor: number,
    explicit: boolean,
  ) => void;
  readonly onSend: SendText;
  readonly replyDrafts?: ReplyDrafts | undefined;
  readonly onRetry?:
    | ((bufferId: number, localSendId: number) => void)
    | undefined;
  readonly onToggleReaction?: ToggleBufferReaction | undefined;
  readonly onRedactMessage?: RedactBufferMessage | undefined;
  readonly settings?: Settings | undefined;
  readonly onChangeSetting?: ((change: SettingChange) => void) | undefined;
  readonly notificationSwitch?: NotificationSwitch | undefined;
  readonly notifySettings?: NotifySettings | undefined;
  readonly account?: AccountControls | undefined;
}

interface MobileScreenProps extends MobileShellData {
  readonly chatsScrollTop: Accessor<number | undefined>;
  readonly chatsScrollVersion: Accessor<number>;
  readonly filter: ChatFilter;
  readonly motion?: PushMotion | undefined;
  readonly inactive?: boolean | undefined;
  readonly query: string;
  readonly retained?: boolean | undefined;
  readonly screen: Screen;
  readonly onBack: () => void;
  readonly onFilter: (filter: ChatFilter) => void;
  readonly onOpen: (bufferId: number, scrollTop: number) => void;
  readonly onMarkChatRead?: ((buffer: BufferProjection) => void) | undefined;
  readonly onToggleChatMute?: ((buffer: BufferProjection) => void) | undefined;
  readonly onRequestChatActions?:
    | ((
        buffer: BufferProjection,
        rect: DOMRect,
        invoker: HTMLButtonElement,
      ) => void)
    | undefined;
  readonly onRequestClose?: ((buffer: BufferProjection) => void) | undefined;
  readonly onOpenDetails?: ((bufferId: number) => void) | undefined;
  readonly onQuery: (query: string) => void;
  readonly onScroll: (scrollTop: number) => void;
  readonly onMotionEnd: () => void;
  readonly onOpenSettings?: ((page: MobileSettingsPage) => void) | undefined;
  readonly onOpenNotifications?: ((target: NotifyTarget) => void) | undefined;
}

export function MobileScreen(props: MobileScreenProps) {
  let element: HTMLDivElement | undefined;
  const settleUnlessMoving = () => {
    if (!movingTransform(element)) props.onMotionEnd();
  };
  const settleSoon = () => queueMicrotask(settleUnlessMoving);
  const onOwnTransform = (handler: () => void) => (event: TransitionEvent) => {
    if (event.target === element && event.propertyName === "transform")
      handler();
  };
  createEffect(
    on(
      () => props.motion?.phase,
      (phase) => {
        if (phase !== undefined && settlesByTransition(phase)) settleSoon();
      },
    ),
  );
  const buffer = () => {
    const screen = props.screen;
    return screen.kind === "chat"
      ? props.buffers.find((item) => item.id === screen.bufferId)
      : undefined;
  };
  const motionOffset = () =>
    props.motion === undefined ? undefined : pushOffset(props.motion);
  const composerNotice = () =>
    props.messageFailureNotices?.get(buffer()?.id ?? -1) ??
    props.composerNotice;
  return (
    <div
      aria-hidden={props.inactive || props.retained || undefined}
      class={styles.screen}
      data-retained={props.retained || undefined}
      inert={props.inactive || props.retained || false}
      data-motion={props.motion?.phase}
      onTransitionCancel={onOwnTransform(settleSoon)}
      onTransitionEnd={onOwnTransform(settleUnlessMoving)}
      ref={element}
      style={{
        "--wl-push-offset": motionOffset(),
        "--wl-push-settle-scale":
          props.motion !== undefined && "durationScale" in props.motion
            ? props.motion.durationScale
            : undefined,
      }}
    >
      <div
        aria-hidden="true"
        class={styles.edgeShadow}
        data-edge-shadow
        style={{ "--wl-push-offset": motionOffset() }}
      />
      {props.screen.kind === "chats" ? (
        <MobileChatList
          buffers={props.buffers}
          filter={props.filter}
          networks={props.networks}
          notificationPromptVisible={props.notificationPromptVisible}
          onDismissNotificationPrompt={props.onDismissNotificationPrompt}
          onFilter={props.onFilter}
          onMarkRead={props.onMarkChatRead}
          onOpen={props.onOpen}
          onQuery={props.onQuery}
          onRequestActions={props.onRequestChatActions}
          onRequestClose={props.onRequestClose}
          onRetryNetwork={props.onRetryNetwork}
          onToggleMute={props.onToggleChatMute}
          onOpenSettings={
            props.onOpenSettings === undefined
              ? undefined
              : () => props.onOpenSettings?.("root")
          }
          onTurnOnNotifications={props.onTurnOnNotifications}
          showConnectionError={!props.retained}
          onScroll={props.onScroll}
          query={props.query}
          restoreScroll={() => props.chatsScrollTop() ?? 0}
          restoreVersion={props.chatsScrollVersion}
        />
      ) : props.screen.kind === "notify" ? (
        <MobileNotifyPicker
          buffers={props.buffers}
          notify={props.notifySettings}
          onBack={props.onBack}
          target={props.screen.target}
        />
      ) : props.screen.kind === "settings" ? (
        <MobileSettings
          account={props.account}
          onBack={props.onBack}
          onChange={(change) => props.onChangeSetting?.(change)}
          onOpenPage={(page) => props.onOpenSettings?.(page)}
          onOpenNotifyException={(row) =>
            props.onOpenNotifications?.({
              kind: "exception",
              networkId: row.networkId,
              conversation: row.exception.conversation,
            })
          }
          page={props.screen.page}
          notifications={props.notificationSwitch}
          notify={props.notifySettings}
          settings={props.settings?.app}
        />
      ) : buffer() !== undefined ? (
        <MobileConversation
          buffer={buffer() as BufferProjection}
          foreground={props.foreground !== false}
          foregroundExitEpoch={props.foregroundExitEpoch}
          commandSpecs={props.commandSpecs}
          composerNotice={composerNotice()}
          completion={props.completion}
          memberships={props.memberships.get(buffer()?.id ?? -1) ?? []}
          historyState={props.historyStates?.get(buffer()?.id ?? -1)}
          messages={props.messages.get(buffer()?.id ?? -1) ?? []}
          timeline={props.timelines?.get(buffer()?.id ?? -1)}
          timelineEnabled={props.timelines !== undefined}
          typers={props.typers?.get(buffer()?.id ?? -1) ?? []}
          network={props.networks.find(
            (network) => network.id === buffer()?.network_id,
          )}
          uploadsFor={props.uploadsFor}
          onBack={props.onBack}
          onLoadHistory={props.onLoadHistory}
          onMarkRead={props.onMarkRead}
          onOpenMembers={() => props.onOpenMembers?.(buffer()?.id ?? 0)}
          onOpenDetails={
            props.onOpenDetails === undefined
              ? undefined
              : () => props.onOpenDetails?.(buffer()?.id ?? 0)
          }
          onOpenDirect={(nick) =>
            props.onOpenDirect?.(buffer()?.network_id ?? 0, nick)
          }
          onDeferDirectIdentity={props.onDeferDirectIdentity}
          onTrustDirectIdentity={props.onTrustDirectIdentity}
          onRequestCompletion={props.onRequestCompletion}
          onRetryNetwork={props.onRetryNetwork}
          showConnectionError={!props.retained}
          onRetry={props.onRetry}
          onSend={props.onSend}
          replyDrafts={props.replyDrafts}
          onToggleReaction={props.onToggleReaction}
          onRedactMessage={props.onRedactMessage}
          visible={!props.inactive && !props.retained}
        />
      ) : null}
    </div>
  );
}

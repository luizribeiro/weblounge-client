import {
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  type ActionId,
  ActionRegistry,
  isActionId,
} from "./actions/action-registry";
import { commandHelp } from "./actions/command-help";
import {
  consumeDebugConnection,
  type DebugConnection,
  debugAutojoin,
} from "./debug-irc-config";
import {
  connectionFailureMessage,
  connectionStateKind,
} from "./engine/connection-state";
import { createEngineClient } from "./engine/createEngineClient";
import type { EngineClient } from "./engine/EngineClient";
import {
  EngineCommandError,
  IncompatibleBuildError,
} from "./engine/EngineClient";
import type { AppSettings } from "./engine/generated/AppSettings";
import type { PushDeploymentConfig } from "./engine/generated/PushDeploymentConfig";
import type { PushState } from "./engine/generated/PushState";
import type {
  BufferProjection,
  CommandSpec,
  CompletionResult,
  EngineClientMessage,
  HistoryState,
  MembershipProjection,
  MessageProjection,
  NetworkProjection,
  TypingProjection,
  VisibilityState,
} from "./engine/protocol";
import type { TimelineView } from "./engine/timeline-store";
import { createCompletionAnswers } from "./features/composer/completion-answers";
import { migrateDraft } from "./features/composer/draft-storage";
import { ImageViewerOutlet } from "./features/image-viewer/ImageViewerOutlet";
import type { MemberWindow } from "./features/members/MemberPanel";
import {
  formatNotificationPromptVisibility,
  isIos,
  type NotificationPromptVisibility,
  notificationSwitchKind,
  pageNotificationsSwitchedOn,
  shouldShowNotificationPrompt,
} from "./features/notifications/notification-prompt-visibility";
import { createEngineNotifyRules } from "./features/settings/engine-notify-rules";
import { createEngineSettings } from "./features/settings/engine-settings";
import {
  type NotificationSwitch,
  type NotificationSwitchSetting,
  pageSwitchStatus,
  pushBlockedIn,
  pushSwitchStatus,
} from "./features/settings/push-settings";
import type { AccountControls } from "./features/settings/settings-page-props";
import { createOpenSearch } from "./features/switcher/open-search";
import { createTabIndicator } from "./features/unread/createTabIndicator";
import { CanvasImageCodec } from "./features/uploads/image-codec";
import { networkUploads } from "./features/uploads/network-uploads";
import { type HostedSession, OneShotAccessToken } from "./hosted/HostedSession";
import { HostedStatus } from "./hosted/HostedStatus";
import {
  requiresAuthorization,
  SessionTokenError,
  SessionTokenProvider,
} from "./hosted/session-token";
import { signOutDevice } from "./hosted/sign-out";
import { withStartupDeadline } from "./hosted/startup-deadline";
import { bufferPath, resolveBufferRoute } from "./navigation/buffer-route";
import {
  initialDestination,
  readLastViewedPath,
  writeLastViewedPath,
} from "./navigation/initial-buffer";
import {
  setEngineDebugReading,
  setNotificationDebugReading,
  setPushDebugSnapshot,
} from "./platform/debug-overlay";
import { setDebugOverlayEnabled } from "./platform/debug-overlays";
import { platformEnvironment } from "./platform/environment";
import { createForegroundSignal } from "./platform/foreground";
import { hostShell } from "./platform/host-shell";
import { nativeBridge } from "./platform/native-bridge/native-bridge";
import { startHostIntegration } from "./platform/native-bridge/native-host";
import { hostNotificationCenter } from "./platform/native-bridge/native-notification-center";
import { hostPushRegistrar } from "./platform/native-bridge/native-push-registrar";
import { supportsPageNotifications } from "./platform/page-notifications/page-notification-capability";
import {
  type PushDelivery,
  type PushSubscriptionStatus,
  pushDeliveryFor,
} from "./platform/page-notifications/page-notification-policy";
import { PageNotifications } from "./platform/page-notifications/page-notifications";
import { PushPendingClock } from "./platform/page-notifications/push-pending-clock";
import {
  closeMessageNotifications,
  conversationReadMarkers,
  syncAppPushState,
} from "./platform/push/app-badge";
import type { DeviceTarget } from "./platform/push/device-target";
import { EnginePushDeviceStore } from "./platform/push/engine-device-store";
import { ForegroundLease } from "./platform/push/foreground-lease";
import {
  ForegroundRecorder,
  foregroundLog,
  readForegroundSnapshot,
} from "./platform/push/foreground-log";
import { pageIsForeground } from "./platform/push/foreground-state";
import {
  decodeOpenRouteMessage,
  type OpenRouteMessage,
} from "./platform/push/open-route-message";
import { consumePendingOpenRoute } from "./platform/push/pending-open-route";
import { buildPushDebugSnapshot } from "./platform/push/push-debug";
import type { PushSynchronizerOptions } from "./platform/push/push-sync";
import {
  type PushRouteDiagnostic,
  PushSynchronizer,
} from "./platform/push/push-sync";
import { decodePushSyncMessage } from "./platform/push/push-sync-channel";
import { PushSyncOwner } from "./platform/push/push-sync-owner";
import { RelayClient } from "./platform/push/relay-client";
import { XhrUploader } from "./platform/upload/uploader";
import {
  onServiceWorkerUpdateReady,
  serviceWorkerUpdateIsReady,
  waitForProductionServiceWorkerUpdate,
} from "./service-worker";
import { ResponsiveShell } from "./shells/ResponsiveShell";
import {
  isMessageKey,
  type MessageKey,
  type MessageValues,
  t,
  translate,
} from "./strings";
import {
  contextMenuRegistry,
  installContextMenuHandler,
} from "./ui/context-menu";
import { createNotifier } from "./ui/notices";
import { Toast } from "./ui/Toast";

const reloadMarker = "weblounge-build-reload";
const notificationPromptReadDeadlineMs = 2_000;

function pushConfigKey(config: PushDeploymentConfig): string {
  return `${config.relay}\0${config.relay_vapid}`;
}

type PushSyncEvent = Extract<
  EngineClientMessage,
  { readonly type: "push_route_required" | "push_state_changed" }
>;

const foregroundLeaseHandoffMilliseconds = 30_000;

interface AppProps {
  beforeReveal?: () => Promise<void>;
  onAppearanceChange?: (appearance: AppSettings) => void;
  engineClient?: EngineClient;
  hostedSession?: HostedSession;
  pushConfig?: PushDeploymentConfig | undefined;
  onReady?: () => void;
  onHostedAuthorizationRequired?: (
    reason: "refresh_failed" | "revoked" | "signed_out" | "worker_restarted",
  ) => void;
  onRetryStartup?: (() => void) | undefined;
  onStartupError?:
    | ((message: string, retry: (() => void) | undefined) => void)
    | undefined;
}

export function App(props: AppProps) {
  const clientId = crypto.randomUUID();
  const startupSyncRequired =
    props.hostedSession !== undefined ||
    (__DEBUG_IRC_CONFIG__ !== null &&
      new URL(window.location.href).searchParams.has("irc-password"));
  const [engineStatus, setEngineStatus] = createSignal(t("hosted.starting"));
  const notifier = createNotifier();
  const [hostedError, setHostedError] = createSignal<string>();
  const [shellReady, setShellReady] = createSignal(!startupSyncRequired);
  const [startupError, setStartupError] = createSignal<string>();
  const [engineReady, setEngineReady] = createSignal(false);
  const [engineStarted, setEngineStarted] = createSignal(false);
  const [startupRevealed, setStartupRevealed] = createSignal(false);
  const [startupContentReady, setStartupContentReady] = createSignal(
    !startupSyncRequired,
  );
  const [startupCapReached, setStartupCapReached] = createSignal(false);
  const [composerNotice, setComposerNotice] = createSignal<string>();
  const [messageFailureNotices, setMessageFailureNotices] = createSignal<
    ReadonlyMap<number, string>
  >(new Map());
  const clearMessageFailureNotice = (bufferId: number) =>
    setMessageFailureNotices((current) => withoutMapKey(current, bufferId));
  const [commandSpecs, setCommandSpecs] = createSignal<CommandSpec[]>();
  const [completion, setCompletion] = createSignal<CompletionResult>();
  const [focusRequest, setFocusRequest] = createSignal<{ bufferId: number }>();
  const [pendingOpenRoute, setPendingOpenRoute] =
    createSignal<OpenRouteMessage>();
  const [bufferRemoval, setBufferRemoval] = createSignal<{
    bufferId: number;
    previousBufferId: number | undefined;
  }>();
  const [networks, setNetworks] = createSignal<NetworkProjection[]>([]);
  const [buffers, setBuffers] = createSignal<BufferProjection[]>([]);
  const [messages] = createSignal<
    ReadonlyMap<number, readonly MessageProjection[]>
  >(new Map());
  const [timelines, setTimelines] = createSignal<
    ReadonlyMap<number, TimelineView>
  >(new Map());
  const [timelineStreamActive, setTimelineStreamActive] = createSignal(false);
  const [memberships] = createSignal<
    ReadonlyMap<number, readonly MembershipProjection[]>
  >(new Map());
  const [historyStates, setHistoryStates] = createSignal<
    ReadonlyMap<number, HistoryState>
  >(new Map());
  const [typers, setTypers] = createSignal<
    ReadonlyMap<number, readonly TypingProjection[]>
  >(new Map());
  const [memberWindows, setMemberWindows] = createSignal<
    ReadonlyMap<string, MemberWindow>
  >(new Map());
  const [loadedNetworkIds, setLoadedNetworkIds] = createSignal<
    ReadonlySet<number>
  >(new Set());
  const [notificationPromptDismissed, setNotificationPromptDismissed] =
    createSignal<boolean>();
  const [notificationPermission, setNotificationPermission] =
    createSignal<NotificationPermission>("default");
  const [enginePushStates, setEnginePushStates] = createSignal<
    ReadonlyMap<number, PushState>
  >(new Map());
  const [relayPushStates, setRelayPushStates] = createSignal<
    ReadonlyMap<number, PushRouteDiagnostic>
  >(new Map());
  const [initialBufferId, setInitialBufferId] = createSignal<number>();
  const [pushSubscription, setPushSubscription] =
    createSignal<PushSubscriptionStatus>("pending");
  const [pushSetupFailed, setPushSetupFailed] = createSignal(false);
  const [shownBufferIds, setShownBufferIds] = createSignal<ReadonlySet<number>>(
    new Set(),
  );
  let pageNotifications: PageNotifications | undefined;
  let client: EngineClient | undefined;
  const uploadTransfer = {
    uploader: new XhrUploader(),
    codec: new CanvasImageCodec(),
  };
  const hostedUploadSession = props.hostedSession;
  const uploadBearer =
    hostedUploadSession === undefined
      ? undefined
      : async () =>
          (
            await new SessionTokenProvider(
              hostedUploadSession.sessionTokenEndpoint,
            ).acquire()
          ).accessToken;
  const engineSettings = createEngineSettings({
    client: () => client,
    started: engineStarted,
    onAppearance: (appearance) => props.onAppearanceChange?.(appearance),
  });
  const notifySettings = createEngineNotifyRules({
    client: () => client,
    started: engineStarted,
    networks,
  });
  const pushWanted = () =>
    engineSettings.current()?.app.push_on_this_device === true;

  const pushFailing = () =>
    pushSetupFailed() ||
    [...relayPushStates().values()].some((diagnostic) => diagnostic.failing);
  let reportedVisibility: VisibilityState | undefined;
  // Render visibility follows document.hidden alone: an unfocused window
  // is still on screen and must keep drawing.
  const reportEngineVisibility = () => {
    const next = document.hidden ? "hidden" : "visible";
    if (client === undefined || next === reportedVisibility) return;
    reportedVisibility = next;
    client.setVisibility(next);
  };
  // Events held while hidden must reach the panes before they count as
  // foreground, or a DM that arrived in the background reads as watched.
  const foreground = createForegroundSignal(reportEngineVisibility);
  let pushSynchronizer: PushSynchronizer | undefined;
  let pushOwner: PushSyncOwner | undefined;
  let pushLeaseOwner: PushSyncOwner | undefined;
  let pushChannel: BroadcastChannel | undefined;
  let pushStartup: Promise<void> | undefined;
  let pushStartupKey: string | undefined;
  let pushRefresh: Promise<void> | undefined;
  let pushTarget: DeviceTarget | undefined;
  let pushSetupGeneration = 0;
  // Turning push back on waits for the previous off's relay cleanup, which shares the stores.
  let pushStopping: Promise<void> = Promise.resolve();
  let notificationPromptLoadId: string | undefined;
  let notificationPromptReadDeadline: number | undefined;
  let loadedPromptConfig: string | undefined;
  let foregroundLease: ForegroundLease | undefined;
  let foregroundLeaseHandoffTimer: number | undefined;
  let appIsForeground = false;
  const foregroundRecorder = new ForegroundRecorder(foregroundLog, () =>
    readForegroundSnapshot(document, navigator, window),
  );
  const pushPendingClock = new PushPendingClock();
  const notificationCenter = hostNotificationCenter();
  const pushRegistrar = hostPushRegistrar();
  const knownPushRequirements = new Map<number, PushSyncEvent>();
  const knownPushStates = new Map<number, PushSyncEvent>();
  const rememberPushSyncEvent = (event: PushSyncEvent) => {
    if (event.type === "push_route_required") {
      knownPushRequirements.set(event.network_id, event);
    } else {
      knownPushStates.set(event.network_id, event);
    }
  };
  let appRoot: HTMLElement | undefined;
  const completionAnswers = createCompletionAnswers(
    setCompletion,
    completionDelay,
  );
  const openSearch = createOpenSearch((envelope) => {
    void client?.send(envelope).catch(() => undefined);
  });
  let restartingHostedAuthorization = false;
  let hostedRefreshNetworkId: number | undefined;
  let preparedHostedNetwork: NetworkProjection | undefined;
  let resolvePreparedHostedNetwork = (_network: NetworkProjection) => {};
  const preparedHostedNetworkReady = new Promise<NetworkProjection>(
    (resolve) => {
      resolvePreparedHostedNetwork = resolve;
    },
  );
  let hostedRefreshPending = false;
  let hostedFallbackTimer: number | undefined;
  let engineInstance: string | undefined;
  let disposed = false;
  let revealingStartup = false;
  let initialNavigationResolved = false;
  let pushedMessagesNetworkId: number | undefined;
  let startupCap: number | undefined;
  let startupSettleFrame: number | undefined;
  let startupConfirmFrame: number | undefined;
  let appPushStateSync = Promise.resolve();
  const startupOnlineNetworks = new Set<number>();
  const startupBufferNetworks = new Set<number>();
  const startupDirectNetworks = new Set<number>();
  const startupHistoryPending = new Set<number>();
  const startupHistoryComplete = new Set<number>();
  const storedNavigationPath = readLastViewedPath();
  const notificationPromptConditions = (): NotificationPromptVisibility => ({
    configured: props.pushConfig !== undefined,
    supported: pushRegistrar.supported(),
    pageNotifications: supportsPageNotifications(window),
    permission: notificationPermission(),
    dismissed: notificationPromptDismissed(),
    ios: isIos(navigator),
    display: platformEnvironment().environment().display,
    nativePush: pushRegistrar.native,
    pushOnThisDevice: engineSettings.current()?.app.push_on_this_device,
    pageNotificationsOn: engineSettings.current()?.app.page_notifications,
  });
  const notificationPromptVisible = () =>
    shouldShowNotificationPrompt(notificationPromptConditions());
  const shellBridge = nativeBridge();
  const openAppSettings =
    shellBridge === undefined
      ? undefined
      : () => void shellBridge.call("open_app_settings").catch(() => undefined);
  const account: AccountControls | undefined =
    props.hostedSession === undefined
      ? undefined
      : {
          membersSite: props.hostedSession.membersSite,
          onSignOut: () => void signOut(),
        };
  const notificationSwitch = (): NotificationSwitch | undefined => {
    const app = engineSettings.current()?.app;
    const permission = notificationPermission();
    const blockedIn = pushBlockedIn(hostShell(), isIos(navigator));
    switch (notificationSwitchKind(notificationPromptConditions())) {
      case "push":
        return {
          kind: "push",
          push: {
            status: pushSwitchStatus({
              enabled: app?.push_on_this_device,
              permission,
              failing: pushFailing(),
            }),
            blockedIn,
            onToggle: (on) => setNotificationSwitch("push_on_this_device", on),
            onRetry: retryPush,
            onOpenSystemSettings: openAppSettings,
          },
        };
      case "page":
        return {
          kind: "page",
          page: {
            status: pageSwitchStatus({
              enabled: app?.page_notifications,
              permission,
            }),
            blockedIn,
            onToggle: (on) => setNotificationSwitch("page_notifications", on),
          },
        };
      case undefined:
        return undefined;
    }
  };

  createEffect(() => {
    setNotificationDebugReading(
      window,
      formatNotificationPromptVisibility(notificationPromptConditions()),
    );
  });

  createEffect(() => {
    setPushDebugSnapshot(
      window,
      buildPushDebugSnapshot(
        notificationPromptConditions(),
        networks(),
        enginePushStates(),
        relayPushStates(),
      ),
    );
  });

  const syncEnginePushState = () => {
    const current = buffers();
    if (current.length === 0) return;
    const networkLabels = new Map(
      networks().map((network) => [network.id, network.label]),
    );
    appPushStateSync = appPushStateSync
      .then(() => waitForProductionServiceWorkerUpdate())
      .then(() => syncAppPushState(current, networkLabels, notificationCenter))
      .catch(() => undefined);
  };
  createEffect(syncEnginePushState);
  createTabIndicator({
    buffers,
    networks,
    settings: engineSettings.current,
  });
  createEffect(() => {
    const networkLabels = new Map(
      networks().map((network) => [network.id, network.label]),
    );
    pageNotifications?.closeRead(
      conversationReadMarkers(buffers(), networkLabels),
    );
  });
  const pushDelivery = (networkId: number): PushDelivery =>
    pushDeliveryFor({
      webPushSupported: pushRegistrar.supported(),
      pushConfigured:
        props.pushConfig !== undefined && props.hostedSession !== undefined,
      permission: notificationPermission(),
      subscription: pushSubscription(),
      registration: enginePushStates().get(networkId),
      pendingForMs: pushPendingClock.pendingForMs(networkId),
    });
  createEffect(() => {
    const config = props.pushConfig;
    const mountedClient = client;
    if (!engineStarted() || config === undefined || mountedClient === undefined)
      return;
    const configKey = `${config.relay}\0${config.relay_vapid}`;
    if (loadedPromptConfig === configKey) return;
    loadedPromptConfig = configKey;
    setNotificationPromptDismissed(undefined);
    const loadId = crypto.randomUUID();
    notificationPromptLoadId = loadId;
    if (notificationPromptReadDeadline !== undefined)
      window.clearTimeout(notificationPromptReadDeadline);
    // A worker-backed Settings read can remain pending when IndexedDB stalls.
    // Optional preference storage must not permanently suppress setup.
    notificationPromptReadDeadline = window.setTimeout(() => {
      if (notificationPromptLoadId === loadId)
        setNotificationPromptDismissed(false);
    }, notificationPromptReadDeadlineMs);
    void mountedClient
      .send({
        id: loadId,
        request: { type: "load_notification_prompt_dismissal" },
      })
      .catch(() => {
        if (notificationPromptLoadId !== loadId) return;
        if (notificationPromptReadDeadline !== undefined)
          window.clearTimeout(notificationPromptReadDeadline);
        notificationPromptReadDeadline = undefined;
        setNotificationPromptDismissed(false);
      });
    void pushRegistrar.permission().then(setNotificationPermission);
  });
  createEffect(
    on(
      [
        engineStarted,
        () => props.pushConfig,
        pushWanted,
        notificationPermission,
      ],
      ([started, config, wanted, permission]) => {
        const mountedClient = client;
        if (!started || config === undefined || mountedClient === undefined)
          return;
        if (wanted && permission === "granted")
          void startConfiguredPush(mountedClient).catch(() => undefined);
        else if (!wanted && engineSettings.current() !== undefined)
          stopConfiguredPush();
      },
    ),
  );
  const showCommandFailure = (error: unknown, input: string) =>
    setComposerNotice(
      error instanceof EngineCommandError
        ? translate(error.messageKey, { input, ...error.values })
        : t("engine.command_failed"),
    );
  const joinChannel = (networkId: number, channel: string) => {
    setComposerNotice(undefined);
    void client
      ?.send({
        id: crypto.randomUUID(),
        request: { type: "join_channel", network_id: networkId, channel },
      })
      .catch((error: unknown) => showCommandFailure(error, `/join ${channel}`));
  };
  const openDirect = (networkId: number, nick: string, focus: boolean) => {
    void client?.send({
      id: crypto.randomUUID(),
      request: { type: "open_direct", network_id: networkId, nick, focus },
    });
  };
  const noticeActions = new ActionRegistry(
    {
      "buffer.open-direct": (context) => {
        if (
          context.targetNetworkId === undefined ||
          context.targetNick === undefined
        ) {
          return;
        }
        openDirect(context.targetNetworkId, context.targetNick, true);
      },
      "debug.overlay": (context) => {
        if (context.debugOverlay === undefined) {
          setComposerNotice(
            "Usage: /debug <viewport|gestures|keyboard|push|off>",
          );
          return;
        }
        const root = document.getElementById("root");
        if (root === null) return;
        setDebugOverlayEnabled(root, window, context.debugOverlay);
        setComposerNotice(undefined);
      },
    },
    "other",
  );

  createEffect(() => {
    const blockingError =
      startupError() ?? (!shellReady() ? hostedError() : undefined);
    if (engineReady() && blockingError !== undefined) {
      props.onStartupError?.(blockingError, props.onRetryStartup);
      if (props.onStartupError !== undefined) return;
    }
    if (
      !engineReady() ||
      (startupError() === undefined &&
        !shellReady() &&
        hostedError() === undefined) ||
      (startupError() === undefined &&
        hostedError() === undefined &&
        !startupContentReady() &&
        !startupCapReached())
    ) {
      return;
    }
    void revealStartup();
  });

  createEffect(() => {
    const pending = pendingOpenRoute();
    if (pending === undefined) return;
    const network = networks().find(
      (candidate) =>
        candidate.label.toLowerCase() === pending.route.network.toLowerCase(),
    );
    if (network !== undefined && pushedMessagesNetworkId !== network.id) {
      pushedMessagesNetworkId = network.id;
      void client
        ?.send({
          id: crypto.randomUUID(),
          request: {
            type: "load_pushed_messages",
            network_id: network.id,
          },
        })
        .catch(() => undefined);
    }
    const resolved = resolveBufferRoute(pending.route, networks(), buffers());
    if (resolved?.kind !== "buffer") return;
    setPendingOpenRoute(undefined);
    pushedMessagesNetworkId = undefined;
    setFocusRequest({ bufferId: resolved.bufferId });
  });

  createEffect(() => {
    if (initialNavigationResolved) return;
    const currentBuffers = buffers();
    const destination = initialDestination(
      window.location.pathname,
      storedNavigationPath,
      networks(),
      currentBuffers,
      loadedNetworkIds(),
    );
    if (destination === undefined) return;
    initialNavigationResolved = true;
    if (destination.kind === "buffer") setInitialBufferId(destination.bufferId);
  });

  onMount(() => {
    const stopForegroundRecorder = foregroundRecorder.install(document, window);
    const removeContextMenuHandler = installContextMenuHandler(document);
    const unregisterContextSurface =
      appRoot === undefined
        ? () => {}
        : contextMenuRegistry.register(appRoot, {
            id: "app-root",
            kind: "chrome",
          });
    const mountedClient = props.engineClient ?? createEngineClient();
    client = mountedClient;
    const notifications = new PageNotifications({
      networkLabel: (networkId) =>
        networks().find((network) => network.id === networkId)?.label,
      pushDelivery,
      switchedOn: () =>
        pageNotificationsSwitchedOn(notificationPromptConditions()),
      pageForeground: () => appIsForeground,
      shownBufferIds,
      openRoute: (route) => {
        window.focus();
        openRoutePath(route);
      },
    });
    pageNotifications = notifications;
    const handledOpenRouteIntents = new Set<string>();
    const applyOpenRoute = (message: OpenRouteMessage) => {
      if (message.intentId !== undefined) {
        if (handledOpenRouteIntents.has(message.intentId)) return;
        handledOpenRouteIntents.add(message.intentId);
      }
      setPendingOpenRoute(message);
    };
    const openRoutePath = (route: string) => {
      const message = decodeOpenRouteMessage({ kind: "open-route", route });
      if (message !== undefined) applyOpenRoute(message);
    };
    const consumeOpenRoute = async (): Promise<boolean> => {
      try {
        const intent = await consumePendingOpenRoute();
        if (disposed || intent === undefined) return false;
        const message = decodeOpenRouteMessage({
          kind: "open-route",
          route: intent.route,
          intentId: intent.id,
        });
        if (message === undefined) return false;
        applyOpenRoute(message);
        return true;
      } catch {
        return false;
      }
    };
    const handleServiceWorkerMessage = (event: MessageEvent<unknown>) => {
      const message = decodeOpenRouteMessage(event.data);
      if (message !== undefined) {
        if (message.intentId === undefined) applyOpenRoute(message);
        else
          void consumeOpenRoute().then((consumed) => {
            if (!consumed) applyOpenRoute(message);
          });
      }
    };
    const stopTargetChange = pushRegistrar.onTargetChange(
      () => void refreshConfiguredPush(mountedClient),
    );
    navigator.serviceWorker?.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );
    const debugConnection =
      __DEBUG_IRC_CONFIG__ === null
        ? null
        : consumeDebugConnection(new URL(window.location.href), (path) =>
            window.history.replaceState(window.history.state, "", path),
          );
    const unsubscribe = mountedClient.subscribe((message) => {
      if (message.type === "notifiable_message_received") {
        notifications.handle(message);
        return;
      }
      if (message.type === "message_redacted") {
        notifications.closeMessages(message.msgids);
        void closeMessageNotifications(
          message.msgids,
          notificationCenter.registrations,
        ).catch(() => undefined);
        return;
      }
      if (message.type === "push_route_required") {
        pushPendingClock.routeRequested(message.network_id);
        rememberPushSyncEvent(message);
      }
      if (message.type === "push_state_changed") {
        rememberPushSyncEvent(message);
        setEnginePushStates((current) =>
          new Map(current).set(message.network_id, message.state),
        );
      }
      if (message.type === "hosted_token_required") {
        void refreshHostedToken(message.network_id);
        return;
      }
      if (
        message.type === "notification_prompt_dismissal_loaded" &&
        message.command_id === notificationPromptLoadId
      ) {
        if (notificationPromptReadDeadline !== undefined)
          window.clearTimeout(notificationPromptReadDeadline);
        notificationPromptReadDeadline = undefined;
        setNotificationPromptDismissed(message.dismissed);
      }
      if (message.type === "ready") {
        const restarted =
          engineInstance !== undefined &&
          engineInstance !== message.engine_instance;
        engineInstance = message.engine_instance;
        if (restarted) {
          if (props.hostedSession !== undefined) {
            void restartHostedAuthorization("worker_restarted");
          } else if (debugConnection !== null) {
            void connectDebugNetwork(mountedClient, debugConnection);
          }
        }
      }
      if (message.type === "diagnostic") {
        if (isMessageKey(message.message)) {
          setEngineDebugReading(
            window,
            message.message,
            translate(message.message),
          );
        } else {
          setEngineStatus(
            t("debug.engine_ready", { message: message.message }),
          );
        }
      }
      if (message.type === "notice") {
        if (
          message.key !== "engine.mark_read_failed" &&
          isMessageKey(message.key)
        ) {
          const action = noticeAction(message.action);
          notifier.notify({
            message: {
              key: message.key,
              values: noticeValues(message.values),
            },
            tone: message.tone,
            ...(action === undefined ? {} : { action }),
          });
        }
        if (message.key === "engine.hosted_auth_failed") {
          void restartHostedAuthorization("revoked");
          return;
        }
        const notice = translate(message.key, message.values);
        if (message.key === "engine.connection_failed") {
          if (props.hostedSession !== undefined && !shellReady())
            setHostedError(notice);
        }
      }
      if (message.type === "message_failed") {
        if (buffers().some((buffer) => buffer.id === message.buffer_id)) {
          setMessageFailureNotices((current) =>
            new Map(current).set(
              message.buffer_id,
              translate(message.message_key),
            ),
          );
        }
      }
      if (
        message.type === "timeline_changed" &&
        message.upserted.some(
          (item) =>
            item.body.family === "message" &&
            (item.body.delivery === "confirmed" ||
              item.body.delivery === "optimistic"),
        )
      )
        clearMessageFailureNotice(message.buffer_id);
      if (message.type === "command_specs_changed") {
        setCommandSpecs(message.specs);
      }
      if (message.type === "command_help_requested") {
        setComposerNotice(commandHelp(commandSpecs() ?? [], message.command));
      }
      openSearch.handle(message);
      if (message.type === "completion_result")
        completionAnswers.answer(message);
      if (
        message.type === "command_result" ||
        message.type === "command_rejected"
      )
        completionAnswers.settle(message.id);
      if (message.type === "focus_buffer_requested") {
        setFocusRequest({ bufferId: message.buffer_id });
      }
      if (message.type === "network_state_changed") {
        if (props.hostedSession !== undefined) {
          preparedHostedNetwork = message.network;
          resolvePreparedHostedNetwork(message.network);
        }
        if (connectionStateKind(message.network.state) === "online") {
          setShellReady(true);
          setHostedError(undefined);
          if (!startupRevealed() && startupSyncRequired) {
            startupOnlineNetworks.add(message.network.id);
            startStartupCap();
            scheduleStartupContentCheck();
          }
        } else {
          const messageKey = connectionFailureMessage(message.network.state);
          if (!shellReady() && messageKey !== undefined) {
            setHostedError(translate(messageKey));
          }
        }
        if (
          !navigator.onLine &&
          !(
            typeof message.network.state === "object" &&
            "offline" in message.network.state &&
            message.network.state.offline.reason === "device_offline"
          )
        ) {
          void mountedClient
            .send({
              id: crypto.randomUUID(),
              request: {
                type: "set_device_online",
                network_id: message.network.id,
                online: false,
              },
            })
            .catch(() => undefined);
        }
      }
      if (message.type === "members_changed") {
        const viewId = message.view_id;
        const version = message.version;
        const windowSize = message.window_size;
        if (
          viewId !== undefined &&
          version !== undefined &&
          windowSize !== undefined
        )
          setMemberWindows((current) =>
            new Map(current).set(viewId, {
              ...message,
              view_id: viewId,
              version,
              window_size: windowSize,
            }),
          );
      }
      if (message.type === "typing_changed") {
        setTypers((current) => {
          const previous = current.get(message.buffer_id) ?? [];
          if (sameTypers(previous, message.typers)) return current;
          const next = new Map(current);
          if (message.typers.length === 0) next.delete(message.buffer_id);
          else next.set(message.buffer_id, message.typers);
          return next;
        });
      }
      if (message.type === "buffers_changed") {
        setLoadedNetworkIds((current) =>
          new Set(current).add(message.network_id),
        );
        if (
          !startupOnlineNetworks.has(message.network_id) &&
          message.buffers.some((buffer) => buffer.kind !== "server")
        ) {
          setShellReady(true);
          setStartupContentReady(true);
        }
        if (
          !startupRevealed() &&
          startupOnlineNetworks.has(message.network_id)
        ) {
          startupBufferNetworks.add(message.network_id);
          trackStartupBuffers(message.buffers);
        }
      }
      if (message.type === "pushed_messages_loaded") {
        setLoadedNetworkIds((current) =>
          new Set(current).add(message.network_id),
        );
        setShellReady(true);
        setStartupContentReady(true);
      }
      if (message.type === "buffer_added" && !startupRevealed()) {
        trackStartupBuffers([message.buffer]);
      }
      if (message.type === "recent_directs_ready" && !startupRevealed()) {
        startupDirectNetworks.add(message.network_id);
        scheduleStartupContentCheck();
      }
      if (
        message.type === "history_state_changed" &&
        !message.loading &&
        !startupRevealed()
      ) {
        startupHistoryComplete.add(message.buffer_id);
        startupHistoryPending.delete(message.buffer_id);
        scheduleStartupContentCheck();
      }
      if (
        message.type === "timeline_changed" &&
        message.reset &&
        !startupRevealed()
      ) {
        startupHistoryComplete.add(message.buffer_id);
        startupHistoryPending.delete(message.buffer_id);
        scheduleStartupContentCheck();
      }
      if (message.type === "draft_key_changed") {
        migrateDraft(message.previous, message.current);
      }
      if (message.type === "buffer_removed") {
        clearMessageFailureNotice(message.buffer_id);
        const current = buffers();
        const index = current.findIndex(
          (buffer) => buffer.id === message.buffer_id,
        );
        setBufferRemoval({
          bufferId: message.buffer_id,
          previousBufferId: index > 0 ? current[index - 1]?.id : undefined,
        });
        setMemberWindows(
          (windows) =>
            new Map(
              [...windows].filter(
                ([, memberWindow]) =>
                  memberWindow.buffer_id !== message.buffer_id,
              ),
            ),
        );
        setTypers((current) => withoutMapKey(current, message.buffer_id));
        setHistoryStates((current) =>
          withoutMapKey(current, message.buffer_id),
        );
      }
      if (message.type === "history_state_changed") {
        setHistoryStates((current) =>
          new Map(current).set(message.buffer_id, {
            at_start: message.at_start,
            loading: message.loading,
          }),
        );
      }
      if (message.type === "timeline_changed") {
        setTimelineStreamActive(true);
        const timeline = mountedClient.timeline(message.buffer_id);
        if (timeline !== undefined)
          setTimelines((current) =>
            new Map(current).set(message.buffer_id, timeline),
          );
      }
      if (message.type === "buffer_removed")
        setTimelines((current) => withoutMapKey(current, message.buffer_id));
      applyDebugEvent(message, setNetworks, setBuffers);
    });
    let updateReady = serviceWorkerUpdateIsReady();
    const publishUpdateReady = () => {
      if (!engineStarted() || !updateReady) return;
      void mountedClient
        .send({
          id: crypto.randomUUID(),
          request: { type: "set_update_ready", ready: true },
        })
        .catch(() => undefined);
    };
    const unsubscribeUpdateReady = onServiceWorkerUpdateReady(() => {
      updateReady = true;
      publishUpdateReady();
    });
    const setAppForeground = (foreground: boolean) => {
      foregroundRecorder.recordForegroundTransition(foreground);
      appIsForeground = foreground;
      if (foreground) {
        notifications.claimPosting();
        if (foregroundLeaseHandoffTimer !== undefined) {
          window.clearTimeout(foregroundLeaseHandoffTimer);
          foregroundLeaseHandoffTimer = undefined;
        }
        pushLeaseOwner?.setEligible(true);
      } else if (foregroundLeaseHandoffTimer === undefined) {
        foregroundLeaseHandoffTimer = window.setTimeout(() => {
          foregroundLeaseHandoffTimer = undefined;
          pushLeaseOwner?.setEligible(false);
        }, foregroundLeaseHandoffMilliseconds);
      }
      if (foreground) {
        void consumeOpenRoute();
        syncEnginePushState();
        reconnectNetworks();
        void refreshConfiguredPush(mountedClient).finally(() => {
          if (appIsForeground) pushOwner?.setEligible(true);
        });
      }
    };
    const updateVisibility = () => {
      void pushRegistrar.permission().then(setNotificationPermission);
      reportEngineVisibility();
      setAppForeground(pageIsForeground(document, navigator));
    };
    const reconnectNetworks = () => {
      for (const network of networks()) {
        void mountedClient
          .send({
            id: crypto.randomUUID(),
            request: { type: "reconnect", network_id: network.id },
          })
          .catch(() => undefined);
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        mountedClient.checkLiveness();
        updateVisibility();
      }
    };
    const leaveForeground = () => {
      if (foregroundLeaseHandoffTimer !== undefined) {
        window.clearTimeout(foregroundLeaseHandoffTimer);
        foregroundLeaseHandoffTimer = undefined;
      }
      foregroundLease?.release();
      pushLeaseOwner?.setEligible(false);
      setAppForeground(false);
    };
    const suspendPushOwnership = () => {
      pushOwner?.setEligible(false);
      leaveForeground();
    };
    const updateConnectivity = () => {
      for (const network of networks()) {
        void mountedClient
          .send({
            id: crypto.randomUUID(),
            request: {
              type: "set_device_online",
              network_id: network.id,
              online: navigator.onLine,
            },
          })
          .catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("focus", updateVisibility);
    window.addEventListener("blur", updateVisibility);
    window.addEventListener("pagehide", suspendPushOwnership);
    document.addEventListener("freeze", suspendPushOwnership);
    document.addEventListener("resume", updateVisibility);
    window.addEventListener("online", updateConnectivity);
    window.addEventListener("offline", updateConnectivity);
    window.addEventListener("pageshow", handlePageShow);
    void consumeOpenRoute();
    const stopHostIntegration = startHostIntegration(
      {
        openRoute: openRoutePath,
        // The app is the only page that could own push, and a registration it started before
        // backgrounding must still finish in the background task iOS grants.
        background: leaveForeground,
        foreground: updateVisibility,
      },
      window.location.pathname,
    );
    updateVisibility();
    void startEngine(
      mountedClient,
      setEngineStatus,
      debugConnection,
      props.hostedSession,
      clientId,
      () => setEngineReady(true),
      () =>
        preparedHostedNetwork ?? networks()[0] ?? preparedHostedNetworkReady,
    ).then((outcome) => {
      if (outcome === "reloading") return;
      if (outcome === "failed") {
        setStartupError("Couldn't start weblounge.");
      }
      if (typeof outcome === "object") {
        void handleInitialHostedFailure(outcome.error);
      }
      setEngineStarted(outcome !== "failed");
      publishUpdateReady();
      setEngineReady(true);
    });
    onCleanup(() => {
      disposed = true;
      pushSetupGeneration += 1;
      if (hostedFallbackTimer !== undefined)
        window.clearTimeout(hostedFallbackTimer);
      if (notificationPromptReadDeadline !== undefined)
        window.clearTimeout(notificationPromptReadDeadline);
      if (foregroundLeaseHandoffTimer !== undefined)
        window.clearTimeout(foregroundLeaseHandoffTimer);
      setNotificationDebugReading(window, undefined);
      setPushDebugSnapshot(window, undefined);
      clearStartupWaits();
      unregisterContextSurface();
      removeContextMenuHandler();
      stopForegroundRecorder();
      stopHostIntegration();
      stopTargetChange();
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("focus", updateVisibility);
      window.removeEventListener("blur", updateVisibility);
      window.removeEventListener("pagehide", suspendPushOwnership);
      document.removeEventListener("freeze", suspendPushOwnership);
      document.removeEventListener("resume", updateVisibility);
      window.removeEventListener("online", updateConnectivity);
      window.removeEventListener("offline", updateConnectivity);
      window.removeEventListener("pageshow", handlePageShow);
      navigator.serviceWorker?.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
      unsubscribe();
      notifications.dispose();
      pageNotifications = undefined;
      unsubscribeUpdateReady();
      foregroundLease?.release();
      pushLeaseOwner?.dispose();
      foregroundLease?.dispose();
      pushOwner?.dispose();
      pushChannel?.close();
      pushSynchronizer?.dispose();
      void mountedClient.close();
    });
  });

  async function pushPermitted(): Promise<boolean> {
    return (
      pushWanted() &&
      pushRegistrar.supported() &&
      (await pushRegistrar.permission()) === "granted"
    );
  }

  function resetPushSetup(): void {
    pushSetupGeneration += 1;
    if (foregroundLeaseHandoffTimer !== undefined) {
      window.clearTimeout(foregroundLeaseHandoffTimer);
      foregroundLeaseHandoffTimer = undefined;
    }
    pushOwner?.dispose();
    foregroundLease?.release();
    pushLeaseOwner?.dispose();
    pushChannel?.close();
    pushSynchronizer?.dispose();
    foregroundLease?.dispose();
    pushOwner = undefined;
    pushLeaseOwner = undefined;
    pushChannel = undefined;
    pushSynchronizer = undefined;
    foregroundLease = undefined;
    pushStartup = undefined;
    pushTarget = undefined;
  }

  function stopConfiguredPush(): void {
    if (pushStartupKey === undefined) return;
    const synchronizer = pushSynchronizer;
    resetPushSetup();
    pushStartupKey = undefined;
    setPushSetupFailed(false);
    setRelayPushStates(new Map());
    const previous = pushStopping;
    pushStopping = previous
      .then(() => synchronizer?.signOut())
      .catch(() => undefined);
  }

  function retryPush(): void {
    setPushSetupFailed(false);
    setRelayPushStates(
      (current) =>
        new Map(
          [...current].map(([id, diagnostic]) => [
            id,
            { ...diagnostic, failing: false },
          ]),
        ),
    );
    if (pushSynchronizer !== undefined) pushSynchronizer.retryNow();
    else if (pushOwner !== undefined)
      pushChannel?.postMessage({ kind: "retry" });
    else if (client !== undefined)
      void startConfiguredPush(client).catch(() => undefined);
  }

  function setNotificationSwitch(
    key: NotificationSwitchSetting,
    on: boolean,
  ): void {
    const choose = (value: boolean) => {
      if (engineSettings.current()?.app[key] !== value)
        engineSettings.change({ scope: "app", setting: { key, value } });
    };
    if (!on || notificationPermission() === "granted") {
      choose(on);
      return;
    }
    if (notificationPermission() === "denied") return;
    void pushRegistrar
      .requestPermission()
      .then((result) => {
        setNotificationPermission(result);
        if (result === "granted") choose(true);
      })
      .catch(() => undefined);
  }

  async function startConfiguredPush(
    mountedClient: EngineClient,
  ): Promise<void> {
    const config = props.pushConfig;
    const session = props.hostedSession;
    if (config === undefined || session === undefined) return;
    const key = pushConfigKey(config);
    if (pushStartupKey !== key) {
      resetPushSetup();
      pushStartupKey = key;
    }
    if (pushStartup !== undefined) return pushStartup;
    const generation = pushSetupGeneration;
    const attempt = runConfiguredPush(
      mountedClient,
      config,
      session,
      generation,
    );
    pushStartup = attempt;
    try {
      await attempt;
      if (pushOwner === undefined && pushStartup === attempt) {
        pushStartup = undefined;
      }
    } catch (error: unknown) {
      if (pushStartup === attempt) pushStartup = undefined;
      if (generation === pushSetupGeneration) {
        setPushSubscription("unavailable");
        setPushSetupFailed(true);
      }
      throw error;
    }
  }

  async function runConfiguredPush(
    mountedClient: EngineClient,
    config: PushDeploymentConfig,
    session: HostedSession,
    generation: number,
  ): Promise<void> {
    await pushStopping;
    if (disposed || generation !== pushSetupGeneration) return;
    if (!(await pushPermitted())) {
      setPushSubscription("unavailable");
      return;
    }
    setPushSubscription("pending");
    setPushSetupFailed(false);
    pushPendingClock.restartSetup();
    await waitForProductionServiceWorkerUpdate();
    if (disposed || generation !== pushSetupGeneration) return;
    const subscription = await pushRegistrar.target(config.relay_vapid);
    if (disposed || generation !== pushSetupGeneration) return;
    setPushSubscription(
      subscription.status === "ready" ? "ready" : "unavailable",
    );
    if (subscription.status !== "ready") return;
    pushTarget = subscription.target;
    const relay = new RelayClient(config.relay);
    const devices = new EnginePushDeviceStore(mountedClient);
    const lease = new ForegroundLease({
      renew: (device, tabId) => relay.renewLease(device, tabId),
      release: (device, tabId) =>
        relay.releaseLease(device, tabId, undefined, () =>
          foregroundRecorder.recordReleaseBeacon(),
        ),
      onAction: (action, result) =>
        foregroundRecorder.recordLease(action, result),
    });
    const storedDevice = await devices
      .load(config.relay)
      .catch(() => undefined);
    if (disposed || generation !== pushSetupGeneration) {
      lease.dispose();
      return;
    }
    if (storedDevice !== undefined) {
      lease.setDevice({
        id: storedDevice.device_id,
        secret: storedDevice.secret,
      });
    }
    const channel =
      typeof BroadcastChannel === "undefined"
        ? undefined
        : new BroadcastChannel(`weblounge-push-sync:${config.relay}`);
    const synchronizerOptions: PushSynchronizerOptions = {
      engine: mountedClient,
      relay,
      relayOrigin: config.relay,
      target: subscription.target,
      devices,
      routes: pushRegistrar.routes(),
      generateRouteKeys: pushRegistrar.generateRouteKeys,
      routesNeedingReregistration: pushRegistrar.routesNeedingReregistration,
      routeContext: (networkId) => {
        const network = networks().find(
          (candidate) => candidate.id === networkId,
        );
        if (network === undefined) return undefined;
        return {
          networkLabel: network.label,
          nickname: network.nickname,
          ...(network.account === undefined
            ? {}
            : { account: network.account }),
        };
      },
      acquireSessionToken: async () => {
        try {
          const token = await new SessionTokenProvider(
            session.sessionTokenEndpoint,
          ).acquire();
          return token.accessToken;
        } catch (error: unknown) {
          if (requiresAuthorization(error)) {
            void restartHostedAuthorization("revoked");
          }
          throw error;
        }
      },
      onAuthorizationRequired: () => void restartHostedAuthorization("revoked"),
      onDeviceReady: (device) => {
        lease.setDevice(device);
        channel?.postMessage({ kind: "device", device });
      },
      onRouteDiagnostic: (diagnostic) => {
        if (generation !== pushSetupGeneration) return;
        setRelayPushStates((current) =>
          new Map(current).set(diagnostic.networkId, diagnostic),
        );
        channel?.postMessage({ kind: "diagnostic", value: diagnostic });
      },
    };
    foregroundLease = lease;
    const leaseOwner = new PushSyncOwner(
      `weblounge-push-lease:${config.relay}`,
      () => {
        lease.setActive(true);
        return () => lease.setActive(false);
      },
      navigator.locks,
      appIsForeground,
    );
    pushLeaseOwner = leaseOwner;
    pushChannel = channel;
    channel?.addEventListener("message", (event: MessageEvent<unknown>) => {
      const message = decodePushSyncMessage(event.data);
      if (message === undefined) return;
      if (message.kind === "device") {
        lease.setDevice(message.device);
      } else if (message.kind === "diagnostic") {
        setRelayPushStates((current) =>
          new Map(current).set(message.value.networkId, message.value),
        );
      } else if (message.kind === "refresh") {
        pushTarget = message.target;
        void pushSynchronizer?.refreshTarget(message.target);
      } else if (message.kind === "retry") {
        pushSynchronizer?.retryNow();
      } else {
        void pushSynchronizer?.signOut();
      }
    });
    const owner = new PushSyncOwner(
      `weblounge-push-sync:${config.relay}`,
      () => {
        if (disposed || generation !== pushSetupGeneration) return () => {};
        const target = pushTarget;
        if (target === undefined) return () => {};
        const synchronizer = new PushSynchronizer({
          ...synchronizerOptions,
          target,
        });
        pushSynchronizer = synchronizer;
        for (const event of knownPushRequirements.values()) {
          synchronizer.handle(event);
        }
        for (const event of knownPushStates.values()) {
          synchronizer.handle(event);
        }
        announceUnknownPushRoutes(mountedClient);
        void synchronizer.refreshTarget(target);
        return () => {
          synchronizer.dispose();
          if (pushSynchronizer === synchronizer) pushSynchronizer = undefined;
        };
      },
      channel === undefined ? null : navigator.locks,
    );
    pushOwner = owner;
  }

  function announceUnknownPushRoutes(mountedClient: EngineClient): void {
    for (const network of networks()) {
      if (knownPushRequirements.has(network.id)) continue;
      void mountedClient
        .send({
          id: crypto.randomUUID(),
          request: { type: "announce_push_route", network_id: network.id },
        })
        .catch(() => undefined);
    }
  }

  function refreshConfiguredPush(mountedClient: EngineClient): Promise<void> {
    pushRefresh ??= runPushRefresh(mountedClient).finally(() => {
      pushRefresh = undefined;
    });
    return pushRefresh;
  }

  async function runPushRefresh(mountedClient: EngineClient): Promise<void> {
    const config = props.pushConfig;
    if (config === undefined || !engineStarted()) return;
    const key = pushConfigKey(config);
    if (pushOwner === undefined || pushStartupKey !== key) {
      await startConfiguredPush(mountedClient);
      return;
    }
    if (!(await pushPermitted())) return;
    const subscription = await pushRegistrar.target(config.relay_vapid);
    if (subscription.status === "ready" && pushStartupKey === key) {
      pushTarget = subscription.target;
      pushChannel?.postMessage({
        kind: "refresh",
        target: subscription.target,
      });
      if (pushSynchronizer !== undefined) {
        await pushSynchronizer.refreshTarget(subscription.target);
      }
    }
  }

  function dismissNotificationPrompt(): void {
    setNotificationPromptDismissed(true);
    if (client === undefined) return;
    void client
      .send({
        id: crypto.randomUUID(),
        request: { type: "dismiss_notification_prompt" },
      })
      .catch(() => undefined);
  }

  function turnOnNotifications(): void {
    void pushRegistrar
      .requestPermission()
      .then(setNotificationPermission)
      .catch(() => undefined);
  }

  async function restartHostedAuthorization(
    reason: "refresh_failed" | "revoked" | "worker_restarted",
  ): Promise<void> {
    if (restartingHostedAuthorization) return;
    restartingHostedAuthorization = true;
    setHostedError(
      reason === "worker_restarted"
        ? t("hosted.restoring")
        : t("hosted.session_expired"),
    );
    // A refresh that failed in transit says nothing about the account; only revocation signs push out.
    await endHostedSession(reason === "revoked");
    props.onHostedAuthorizationRequired?.(reason);
  }

  async function signOut(): Promise<void> {
    if (restartingHostedAuthorization) return;
    restartingHostedAuthorization = true;
    await signOutDevice({
      endSession: () => endHostedSession(true),
      notifications: notificationCenter,
      deviceStorage: localStorage,
      sessionStorage,
    });
    props.onHostedAuthorizationRequired?.("signed_out");
  }

  async function endHostedSession(signOutPush: boolean): Promise<void> {
    if (signOutPush) {
      if (pushSynchronizer !== undefined) {
        await pushSynchronizer.signOut().catch(() => undefined);
      } else {
        pushChannel?.postMessage({ kind: "sign_out" });
      }
    }
    const network = networks()[0];
    if (network !== undefined && client !== undefined) {
      await client
        .send({
          id: crypto.randomUUID(),
          request: {
            type: "expire_hosted_authentication",
            network_id: network.id,
          },
        })
        .catch(() => undefined);
    }
  }

  async function handleInitialHostedFailure(error: unknown): Promise<void> {
    if (requiresAuthorization(error)) {
      await restartHostedAuthorization("revoked");
      return;
    }
    if (error instanceof Error) setHostedError(error.message);
    const network = networks()[0];
    if (network !== undefined && client !== undefined) {
      await client
        .send({
          id: crypto.randomUUID(),
          request: {
            type: "hosted_token_unavailable",
            network_id: network.id,
          },
        })
        .catch(() => undefined);
    }
    if (error instanceof SessionTokenError && error.kind === "transient") {
      // wait-ok: a bounded recovery window lets the visible Retry act first.
      hostedFallbackTimer = window.setTimeout(() => {
        hostedFallbackTimer = undefined;
        void restartHostedAuthorization("refresh_failed");
      }, 3_000);
    }
  }

  async function refreshHostedToken(networkId: number): Promise<void> {
    const session = props.hostedSession;
    if (session === undefined || client === undefined || hostedRefreshPending)
      return;
    hostedRefreshPending = true;
    if (hostedFallbackTimer !== undefined) {
      window.clearTimeout(hostedFallbackTimer);
      hostedFallbackTimer = undefined;
    }
    try {
      const token = await new SessionTokenProvider(
        session.sessionTokenEndpoint,
      ).acquire();
      hostedRefreshNetworkId = undefined;
      setHostedError(undefined);
      await client.send({
        id: crypto.randomUUID(),
        request: {
          type: "reconnect_hosted",
          network_id: networkId,
          oauth_token: token.accessToken,
        },
      });
    } catch (error: unknown) {
      if (requiresAuthorization(error)) {
        await restartHostedAuthorization("revoked");
        return;
      }
      hostedRefreshNetworkId = networkId;
      if (error instanceof Error) setHostedError(error.message);
      await client
        .send({
          id: crypto.randomUUID(),
          request: { type: "hosted_token_unavailable", network_id: networkId },
        })
        .catch(() => undefined);
      if (error instanceof SessionTokenError && error.kind === "transient") {
        // wait-ok: a bounded recovery window lets the visible Retry act first.
        hostedFallbackTimer = window.setTimeout(() => {
          hostedFallbackTimer = undefined;
          void restartHostedAuthorization("refresh_failed");
        }, 3_000);
      }
    } finally {
      hostedRefreshPending = false;
    }
  }

  async function revealStartup(): Promise<void> {
    if (revealingStartup || startupRevealed()) return;
    revealingStartup = true;
    clearStartupWaits();
    await props.beforeReveal?.();
    if (disposed) return;
    setStartupRevealed(true);
    props.onReady?.();
  }

  function startStartupCap(): void {
    if (startupCap !== undefined) return;
    // wait-ok: this is the product's fixed upper bound for startup hydration.
    startupCap = window.setTimeout(() => {
      startupCap = undefined;
      setStartupCapReached(true);
    }, 400);
  }

  function trackStartupBuffers(current: readonly BufferProjection[]): void {
    cancelStartupSettle();
    for (const buffer of current) {
      if (buffer.kind !== "server" && !startupHistoryComplete.has(buffer.id)) {
        startupHistoryPending.add(buffer.id);
      }
    }
    scheduleStartupContentCheck();
  }

  function scheduleStartupContentCheck(): void {
    cancelStartupSettle();
    if (
      startupOnlineNetworks.size === 0 ||
      [...startupOnlineNetworks].some(
        (networkId) =>
          !startupBufferNetworks.has(networkId) ||
          !startupDirectNetworks.has(networkId),
      ) ||
      startupHistoryPending.size > 0
    ) {
      return;
    }
    startupSettleFrame = requestAnimationFrame(() => {
      startupSettleFrame = undefined;
      startupConfirmFrame = requestAnimationFrame(() => {
        startupConfirmFrame = undefined;
        if (startupHistoryPending.size > 0) return;
        if (startupCap !== undefined) window.clearTimeout(startupCap);
        startupCap = undefined;
        setStartupContentReady(true);
      });
    });
  }

  function cancelStartupSettle(): void {
    if (startupSettleFrame !== undefined)
      cancelAnimationFrame(startupSettleFrame);
    if (startupConfirmFrame !== undefined)
      cancelAnimationFrame(startupConfirmFrame);
    startupSettleFrame = undefined;
    startupConfirmFrame = undefined;
  }

  function clearStartupWaits(): void {
    if (startupCap !== undefined) window.clearTimeout(startupCap);
    startupCap = undefined;
    cancelStartupSettle();
  }

  return (
    <div
      data-app-root="true"
      ref={(element) => {
        appRoot = element;
      }}
    >
      <p
        aria-hidden={startupRevealed() ? undefined : "true"}
        class="visually-hidden"
        role={startupRevealed() ? "status" : undefined}
      >
        {engineStatus()}
      </p>
      {!engineReady() ? null : startupError() !== undefined ? (
        startupRevealed() || props.onStartupError === undefined ? (
          <HostedStatus
            message={startupError() ?? ""}
            error
            onRetry={props.onRetryStartup}
          />
        ) : null
      ) : !shellReady() ? (
        (startupRevealed() || props.onStartupError === undefined) &&
        hostedError() !== undefined ? (
          <HostedStatus
            message={hostedError() ?? ""}
            error
            onRetry={() => {
              if (hostedRefreshNetworkId === undefined) {
                props.onRetryStartup?.();
                return;
              }
              void refreshHostedToken(hostedRefreshNetworkId);
            }}
          />
        ) : null
      ) : (
        <ResponsiveShell
          activeBufferId={initialBufferId()}
          foreground={foreground()}
          foregroundExitEpoch={foreground.exitEpoch()}
          memberViewScope={clientId}
          networks={networks()}
          notificationPromptVisible={notificationPromptVisible()}
          onDismissNotificationPrompt={dismissNotificationPrompt}
          buffers={buffers()}
          bufferRemoval={bufferRemoval()}
          commandSpecs={commandSpecs()}
          composerNotice={composerNotice()}
          messageFailureNotices={messageFailureNotices()}
          completion={completion()}
          focusRequest={focusRequest()}
          messages={messages()}
          timelines={timelineStreamActive() ? timelines() : undefined}
          memberships={memberships()}
          historyStates={historyStates()}
          typers={typers()}
          memberWindows={memberWindows()}
          onMarkRead={(bufferId, through) => {
            if (client === undefined) return;
            void client
              .send({
                id: crypto.randomUUID(),
                request: { type: "mark_read", buffer_id: bufferId, through },
              })
              .catch(() => undefined);
          }}
          onLoadHistory={(bufferId, direction) => {
            if (client === undefined) return;
            void client
              .send({
                id: crypto.randomUUID(),
                request: {
                  type: "load_history",
                  buffer_id: bufferId,
                  direction,
                },
              })
              .catch(() => undefined);
          }}
          onSelectBuffer={(bufferId) => {
            const path = pathForBuffer(bufferId);
            if (path !== undefined) writeLastViewedPath(path);
          }}
          onFocusedBufferChange={(bufferId) => {
            setShownBufferIds(
              new Set(bufferId === undefined ? [] : [bufferId]),
            );
            client?.setFocusedTimelineBuffer(bufferId);
            setTimelines(
              (current) =>
                new Map(
                  [...current.keys()].flatMap((id) => {
                    const timeline = client?.timeline(id);
                    return timeline === undefined ? [] : [[id, timeline]];
                  }),
                ),
            );
          }}
          onTurnOnNotifications={turnOnNotifications}
          notificationSwitch={notificationSwitch()}
          notifySettings={notifySettings()}
          account={account}
          settings={engineSettings.current()}
          onChangeSetting={engineSettings.change}
          pathForBuffer={pathForBuffer}
          uploadsFor={(network) =>
            client === undefined
              ? undefined
              : networkUploads(network, {
                  ...uploadTransfer,
                  engine: client,
                  bearer: uploadBearer,
                })
          }
          onSend={(bufferId, text, replyTo) => {
            if (client === undefined) return Promise.resolve(false);
            setComposerNotice(undefined);
            clearMessageFailureNotice(bufferId);
            const uiResult = noticeActions.runInput(text, {
              bufferCount: buffers().length,
              listActive: false,
            });
            if (uiResult !== undefined)
              return Promise.resolve(uiResult === "ran");
            return client
              .send({
                id: crypto.randomUUID(),
                request: {
                  type: "submit_input",
                  buffer_id: bufferId,
                  input: text,
                  ...(replyTo === undefined ? {} : { reply_to: replyTo }),
                },
              })
              .then(() => true)
              .catch((error: unknown) => {
                showCommandFailure(error, text);
                return false;
              });
          }}
          onRequestCompletion={(bufferId, input, cursor, explicit) => {
            if (client === undefined) return;
            const id = crypto.randomUUID();
            completionAnswers.begin(id);
            const uiCompletion = noticeActions.completeInput(
              id,
              bufferId,
              input,
              cursor,
            );
            if (uiCompletion !== undefined) {
              setCompletion(uiCompletion);
              return;
            }
            void client
              .send({
                id,
                request: {
                  type: "complete_input",
                  buffer_id: bufferId,
                  input,
                  cursor,
                  explicit,
                },
              })
              .catch(() => undefined);
          }}
          onRequestMembers={(viewId, bufferId, offset, filter = "") => {
            if (client === undefined) return;
            void client.send({
              id: crypto.randomUUID(),
              request: {
                type: "request_members",
                buffer_id: bufferId,
                view_id: viewId,
                offset,
                filter,
              },
            });
          }}
          openSearch={openSearch}
          onJoinChannel={joinChannel}
          onOpenDirect={(networkId, nick) => {
            noticeActions.run("buffer.open-direct", {
              bufferCount: buffers().length,
              listActive: false,
              targetNetworkId: networkId,
              targetNick: nick,
            });
          }}
          onReopenDirect={openDirect}
          onDeferDirectIdentity={(bufferId) => {
            if (client === undefined) return;
            void client.send({
              id: crypto.randomUUID(),
              request: {
                type: "defer_direct_identity",
                buffer_id: bufferId,
              },
            });
          }}
          onTrustDirectIdentity={(bufferId) => {
            if (client === undefined) return;
            void client.send({
              id: crypto.randomUUID(),
              request: {
                type: "trust_direct_identity",
                buffer_id: bufferId,
              },
            });
          }}
          onRetryNetwork={(networkId) => {
            if (client === undefined) return;
            const network = networks().find(
              (candidate) => candidate.id === networkId,
            );
            if (
              props.hostedSession !== undefined &&
              network !== undefined &&
              typeof network.state === "object" &&
              "failed" in network.state &&
              network.state.failed.reason === "authentication"
            ) {
              void restartHostedAuthorization("revoked");
              return;
            }
            void client.send({
              id: crypto.randomUUID(),
              request: { type: "reconnect", network_id: networkId },
            });
          }}
          onRedactMessage={(bufferId, messageId) => {
            if (client === undefined) return;
            void client
              .send({
                id: crypto.randomUUID(),
                request: {
                  type: "redact_message",
                  buffer_id: bufferId,
                  message_id: messageId,
                },
              })
              .catch(() => undefined);
          }}
          onToggleReaction={(bufferId, messageId, reaction) => {
            if (client === undefined) return;
            void client.send({
              id: crypto.randomUUID(),
              request: {
                type: "toggle_reaction",
                buffer_id: bufferId,
                message_id: messageId,
                reaction,
              },
            });
          }}
          onRetry={(bufferId, localSendId) => {
            if (client === undefined) return;
            clearMessageFailureNotice(bufferId);
            void client.send({
              id: crypto.randomUUID(),
              request: {
                type: "retry_message",
                buffer_id: bufferId,
                local_send_id: localSendId,
              },
            });
          }}
        />
      )}
      <Show when={notifier.notice()}>
        {(notice) => (
          <Toast
            notice={notice()}
            onAction={runNoticeAction}
            onDismiss={notifier.dismiss}
          />
        )}
      </Show>
      <ImageViewerOutlet />
    </div>
  );

  function pathForBuffer(bufferId: number): string | undefined {
    const buffer = buffers().find((candidate) => candidate.id === bufferId);
    const network = networks().find(
      (candidate) => candidate.id === buffer?.network_id,
    );
    return buffer === undefined || network === undefined
      ? undefined
      : bufferPath(network, buffer);
  }

  function runNoticeAction(action: ActionId): void {
    const values = notifier.notice()?.message.values;
    const networkId = Number(values?.network_id);
    noticeActions.run(action, {
      bufferCount: buffers().length,
      listActive: false,
      ...(Number.isSafeInteger(networkId)
        ? { targetNetworkId: networkId }
        : {}),
      ...(values?.target === undefined ? {} : { targetNick: values.target }),
    });
  }
}

function completionDelay(): number {
  if (__DEBUG_IRC_CONFIG__ === null) return 0;
  const value = new URL(window.location.href).searchParams.get(
    "completion-delay",
  );
  if (value === null) return 0;
  const delay = Number.parseInt(value, 10);
  return Number.isFinite(delay) ? Math.max(0, Math.min(delay, 1_000)) : 0;
}

function noticeAction(
  action: { readonly label: string; readonly run: string } | null,
): { readonly label: MessageKey; readonly run: ActionId } | undefined {
  if (
    action === null ||
    !isMessageKey(action.label) ||
    !isActionId(action.run)
  ) {
    return undefined;
  }
  return { label: action.label, run: action.run };
}

function noticeValues(
  values: Readonly<Record<string, string | undefined>>,
): MessageValues {
  return {
    ...(values.input === undefined ? {} : { input: values.input }),
    ...(values.modes === undefined ? {} : { modes: values.modes }),
    ...(values.nick === undefined ? {} : { nick: values.nick }),
    ...(values.network_id === undefined
      ? {}
      : { network_id: values.network_id }),
    ...(values.target === undefined ? {} : { target: values.target }),
    ...(values.text === undefined ? {} : { text: values.text }),
  };
}

async function startEngine(
  client: EngineClient,
  setStatus: (status: string) => void,
  debugConnection: DebugConnection | null,
  hostedSession: HostedSession | undefined,
  clientId: string,
  onEngineReady: () => void,
  hostedNetwork: () => NetworkProjection | Promise<NetworkProjection>,
): Promise<"ready" | "failed" | "reloading" | { readonly error: unknown }> {
  try {
    await withStartupDeadline(
      async () => {
        await client.start({
          build_id: __BUILD_ID__,
          client_id: clientId,
          last_revision: null,
          shell: "web",
        });
        sessionStorage.removeItem(reloadMarker);
        await client.send({
          id: crypto.randomUUID(),
          request: {
            type: "diagnostic",
            message: t("debug.wasm_round_trip"),
          },
        });
        if (hostedSession !== undefined) {
          await client.send({
            id: crypto.randomUUID(),
            request: {
              type: "prepare_hosted",
              label: hostedSession.network.name,
              endpoint: hostedSession.network.endpoint,
              nickname: "*",
              autojoin: hostedSession.network.autojoin,
            },
          });
        } else if (debugConnection !== null) {
          await connectDebugNetwork(client, debugConnection);
        }
      },
      () => new Error(t("shell.engine_timeout")),
    );
    onEngineReady();
  } catch (error: unknown) {
    if (hostedSession?.startupCancelled?.() === true) return "reloading";
    if (error instanceof IncompatibleBuildError) {
      return recoverFromBuildMismatch(setStatus) ? "reloading" : "failed";
    }
    console.error(
      "[weblounge startup] The chat engine failed to start.",
      error,
    );
    await client.close().catch(() => undefined);
    setStatus(t("shell.engine_start_failed"));
    return "failed";
  }
  if (hostedSession === undefined) return "ready";
  try {
    const pendingToken = await hostedSession.token;
    const token =
      pendingToken instanceof OneShotAccessToken
        ? pendingToken
        : pendingToken.type === "token"
          ? pendingToken.token
          : (() => {
              throw pendingToken.error;
            })();
    const network = await hostedNetwork();
    if (connectionStateKind(network.state) !== "online") {
      await client.send({
        id: crypto.randomUUID(),
        request: {
          type: "reconnect_hosted",
          network_id: network.id,
          oauth_token: token.take(),
        },
      });
    }
    return "ready";
  } catch (error: unknown) {
    if (hostedSession.startupCancelled?.() === true) return "reloading";
    return { error };
  }
}

async function connectDebugNetwork(
  client: EngineClient,
  connection: DebugConnection,
): Promise<void> {
  if (__DEBUG_IRC_CONFIG__ === null) return;
  await client.send({
    id: crypto.randomUUID(),
    request: {
      type: "connect",
      label: "Local Ergo",
      endpoint: __DEBUG_IRC_CONFIG__.endpoint,
      nickname: connection.nickname ?? __DEBUG_IRC_CONFIG__.nickname,
      sasl: {
        account: connection.account ?? __DEBUG_IRC_CONFIG__.account,
        password: connection.password,
      },
      autojoin: debugAutojoin(connection, __DEBUG_IRC_CONFIG__.channel),
      allow_insecure: __DEBUG_IRC_CONFIG__.allowInsecure,
    },
  });
}

function applyDebugEvent(
  message: EngineClientMessage,
  setNetworks: (
    update: (current: NetworkProjection[]) => NetworkProjection[],
  ) => void,
  setBuffers: (
    update: (current: BufferProjection[]) => BufferProjection[],
  ) => void,
): void {
  if (message.type === "network_state_changed") {
    setNetworks((current) => upsert(current, message.network));
  } else if (message.type === "buffers_changed") {
    setBuffers((current) => [
      ...current.filter((buffer) => buffer.network_id !== message.network_id),
      ...message.buffers,
    ]);
  } else if (message.type === "buffer_added") {
    setBuffers((current) => upsert(current, message.buffer));
  } else if (message.type === "buffer_removed") {
    setBuffers((current) =>
      current.filter((buffer) => buffer.id !== message.buffer_id),
    );
  } else if (message.type === "buffer_updated") {
    setBuffers((current) =>
      current.map((buffer) =>
        buffer.id === message.buffer.id ? message.buffer : buffer,
      ),
    );
  }
}

function sameTypers(
  left: readonly TypingProjection[],
  right: readonly TypingProjection[],
): boolean {
  return (
    left.length === right.length &&
    left.every((typer, index) => {
      const candidate = right[index];
      return (
        candidate !== undefined &&
        typer.nick === candidate.nick &&
        typer.nick_color_index === candidate.nick_color_index &&
        typer.paused === candidate.paused
      );
    })
  );
}

function upsert<T extends { id: number }>(current: T[], value: T): T[] {
  const existing = current.findIndex((item) => item.id === value.id);
  if (existing === -1) return [...current, value];
  return current.map((item, index) => (index === existing ? value : item));
}

function withoutMapKey<Value>(
  current: ReadonlyMap<number, Value>,
  key: number,
): ReadonlyMap<number, Value> {
  const next = new Map(current);
  next.delete(key);
  return next;
}

export function recoverFromBuildMismatch(
  setStatus: (status: string) => void,
  storage: Pick<Storage, "getItem" | "setItem"> = sessionStorage,
  reload: () => void = () => location.reload(),
): boolean {
  if (storage.getItem(reloadMarker) === __BUILD_ID__) {
    setStatus("Engine update failed; reload site data to recover");
    return false;
  }

  storage.setItem(reloadMarker, __BUILD_ID__);
  reload();
  return true;
}

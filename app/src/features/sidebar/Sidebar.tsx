import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import {
  type ActionContext,
  type ActionEntry,
  type ActionRegistry,
  jumpActionId,
  jumpSlots,
  type UiActionId,
} from "../../actions/action-registry";
import { targetContext as actionTargetContext } from "../../actions/conversation-context";
import { connectionPresentation } from "../../engine/connection-state";
import type { NetworkProjection } from "../../engine/protocol";
import { platformEnvironment } from "../../platform/environment";
import { windowDragRegion } from "../../platform/window-controls";
import { t, translate } from "../../strings";
import { ChairMark } from "../../ui/ChairMark";
import { ConfirmationDialog } from "../../ui/ConfirmationDialog";
import { ConnectionErrorStrip } from "../../ui/ConnectionErrorStrip";
import {
  ContextMenu,
  type ContextMenuItem,
  type ContextMenuSection,
} from "../../ui/ContextMenu";
import {
  connectionSweepAtRest,
  createConnectionProgress,
} from "../../ui/connection-progress";
import type { ContextMenuRequest } from "../../ui/context-menu";
import { HeaderIconButton } from "../../ui/HeaderIconButton";
import { GearIcon } from "../../ui/icons/GearIcon";
import { Line } from "../../ui/Line";
import {
  NotificationPrompt,
  type NotificationPromptControls,
} from "../notifications/NotificationPrompt";
import { levelSection, notifyActionIcon } from "../notifications/notify-menu";
import { createModifierHold } from "./modifier-hold";
import { NetworkSection, type SidebarBuffer } from "./NetworkSection";
import styles from "./Sidebar.module.css";
import {
  SWITCHER_LAUNCHER_VARIANT,
  SwitcherLauncher,
} from "./SwitcherLauncher";
import { focusAfterClose } from "./sidebar-close";
import {
  jumpSlotsById,
  networkBuffers,
  sidebarRowIds,
  wrappedNeighbourId,
} from "./sidebar-order";

export interface SidebarListController {
  readonly next: () => void;
  readonly open: () => void;
  readonly previous: () => void;
}

interface SidebarProps extends NotificationPromptControls {
  readonly networks: readonly NetworkProjection[];
  readonly buffers: readonly SidebarBuffer[];
  readonly activeBufferId?: number | undefined;
  readonly visibleBufferIds: ReadonlySet<number>;
  readonly registry: ActionRegistry;
  readonly commandContext: ActionContext;
  readonly registerListController: (
    controller: SidebarListController | undefined,
  ) => void;
  readonly onRetryNetwork?: ((networkId: number) => void) | undefined;
  readonly onCloseDirect?:
    | ((
        buffer: SidebarBuffer,
        nextBufferId: number | undefined,
      ) => Promise<boolean>)
    | undefined;
  readonly closedConversation?:
    | { readonly title: string; readonly onUndo: () => void }
    | undefined;
}

export function Sidebar(props: SidebarProps) {
  const platform = platformEnvironment();
  let brand: HTMLDivElement | undefined;
  const [rovingId, setRovingId] = createSignal<number>();
  const [menuRequest, setMenu] = createSignal<{
    readonly request: ContextMenuRequest;
    readonly target: SidebarBuffer;
  }>();
  const [confirmation, setConfirmation] = createSignal<{
    readonly entry: ActionEntry;
    readonly context: ActionContext;
    readonly invoker: HTMLElement;
    readonly title: string;
  }>();
  const elements = new Map<number, HTMLButtonElement>();
  const orderedIds = () => sidebarRowIds(props.networks, props.buffers);
  const jumpHintsHeld = createModifierHold(
    window,
    props.registry.modifierChord(jumpActionId(1)),
    (event) =>
      jumpSlots.some((slot) =>
        props.registry.matchesBinding(jumpActionId(slot), event),
      ),
  );
  const jumpSlotsByBuffer = createMemo(() =>
    jumpSlotsById(props.networks, props.buffers, jumpSlots.length),
  );
  const connection = () => connectionPresentation(props.networks);
  const available = (id: UiActionId) =>
    props.registry.availability(id, props.commandContext).state === "available";
  const switcherAvailable = () => available("switcher.open");
  const switcherLauncher = () => (
    <SwitcherLauncher
      label={props.registry.title("switcher.open")}
      onClick={() => run("switcher.open")}
      shortcut={props.registry.bindingLabel("switcher.open")}
    />
  );
  const lightsRowShown = () => platform.windowControls() === "overlay";
  const headerButtons = () => (
    <div class={styles.headerButtons}>
      <Show when={switcherAvailable() && SWITCHER_LAUNCHER_VARIANT === "icon"}>
        {switcherLauncher()}
      </Show>
      <Show when={available("settings.open")}>
        <HeaderIconButton
          ariaKeyShortcuts={props.registry.ariaKeyShortcuts("settings.open")}
          hasPopup="dialog"
          label={props.registry.title("settings.open")}
          onClick={() => run("settings.open")}
          shortcut={props.registry.bindingLabel("settings.open")}
        >
          <GearIcon />
        </HeaderIconButton>
      </Show>
    </div>
  );
  const progress = createConnectionProgress(() => connection().progressing, {
    atRest: () => connectionSweepAtRest(brand),
    interrupted: () => connection().error !== undefined,
    mode: "sweep-then-fill",
    prefersReducedMotion: platform.prefersReducedMotion,
  });
  const run = (id: UiActionId, target?: SidebarBuffer) =>
    props.registry.run(id, {
      ...props.commandContext,
      ...(target === undefined
        ? {}
        : {
            targetBufferId: target.id,
            targetNetworkId: target.network_id,
          }),
    });
  const targetContext = (target: SidebarBuffer): ActionContext =>
    actionTargetContext(props.commandContext, target, props.networks);
  const openMenu = (target: SidebarBuffer, request: ContextMenuRequest) => {
    if (props.registry.channelMenu(targetContext(target)).length === 0) return;
    setMenu({ request, target });
  };
  /** The open menu follows its conversation, so a change made from it shows if it reopens at once. */
  const menu = createMemo(() => {
    const opened = menuRequest();
    if (opened === undefined) return undefined;
    const target =
      props.buffers.find((buffer) => buffer.id === opened.target.id) ??
      opened.target;
    return {
      context: targetContext(target),
      request: opened.request,
      target,
      title: target.title,
    };
  });
  const runTargetEntry = (
    entry: ActionEntry,
    context: ActionContext,
    target: SidebarBuffer,
    invoker: HTMLElement,
  ) => {
    if (entry.command?.name === "close" && target.kind === "direct") {
      void closeDirect(target);
      return;
    }
    const result = props.registry.run(entry.id, context, "menu");
    if (result === "confirmation_required")
      setConfirmation({ entry, context, invoker, title: target.title });
  };
  const selectMenuEntry = (
    entry: ActionEntry,
    current: NonNullable<ReturnType<typeof menu>>,
  ) =>
    runTargetEntry(
      entry,
      current.context,
      current.target,
      current.request.invoker,
    );
  const closeHandler = (target: SidebarBuffer): (() => void) | undefined => {
    if (target.kind === "direct") return () => void closeDirect(target);
    const context = targetContext(target);
    const leave = props.registry
      .channelMenu(context)
      .find((entry) => entry.command?.name === "part");
    if (leave === undefined) return undefined;
    return () => {
      const invoker = elements.get(target.id);
      if (invoker !== undefined)
        runTargetEntry(leave, context, target, invoker);
    };
  };
  const menuItems = (destructive: boolean): readonly ContextMenuItem[] => {
    const current = menu();
    if (current === undefined) return [];
    return props.registry
      .channelMenu(current.context)
      .filter((entry) => isDestructive(entry) === destructive)
      .map((entry) => ({
        id: entry.id,
        label: entry.title,
        Icon: notifyActionIcon(entry.id),
        onSelect: () => selectMenuEntry(entry, current),
      }));
  };
  const notifySection = (): ContextMenuSection => {
    const current = menu();
    return current === undefined
      ? { id: "notify-level", items: [] }
      : levelSection(props.registry, current.context, t("notify.menu_group"));
  };
  const closeDirect = async (target: SidebarBuffer) => {
    const next = focusAfterClose(orderedIds(), target.id);
    if ((await props.onCloseDirect?.(target, next)) !== true) return;
    if (next !== undefined) {
      setRovingId(next);
      queueMicrotask(() => elements.get(next)?.focus({ preventScroll: true }));
    }
  };
  const move = (offset: -1 | 1) => {
    const target = wrappedNeighbourId(
      orderedIds(),
      rovingId() ?? props.activeBufferId,
      offset,
    );
    if (target === undefined) return;
    setRovingId(target);
    elements.get(target)?.focus();
  };
  const controller: SidebarListController = {
    next: () => move(1),
    previous: () => move(-1),
    open: () => {
      const id = rovingId() ?? props.activeBufferId;
      if (id !== undefined) elements.get(id)?.click();
    },
  };
  props.registerListController(controller);
  onCleanup(() => props.registerListController(undefined));

  createEffect(() => {
    const ids = orderedIds();
    if (
      props.activeBufferId !== undefined &&
      ids.includes(props.activeBufferId)
    ) {
      setRovingId(props.activeBufferId);
    } else if (!ids.includes(rovingId() ?? -1)) {
      setRovingId(ids[0]);
    }
  });

  return (
    <aside
      aria-label={t("sidebar.channel_list")}
      class={styles.sidebar}
      data-sidebar="true"
    >
      <Show when={lightsRowShown()}>
        <div
          class={styles.lightsRow}
          data-sidebar-lights-row="true"
          data-tauri-drag-region={windowDragRegion(platform.windowControls())}
        >
          {headerButtons()}
        </div>
      </Show>
      <div
        class={styles.brand}
        data-connection-brand="true"
        data-connection-shimmer="true"
        data-connection-phase={
          progress.phase() === "idle" ? undefined : progress.phase()
        }
        data-connection-progress={progress.active() || undefined}
        data-connection-visible={platform.pageVisible() || undefined}
        onAnimationEnd={progress.handleAnimationEnd}
        onAnimationIteration={progress.handleAnimationIteration}
        ref={brand}
      >
        <ChairMark
          class={styles.logo}
          data-connection-error={connection().error !== undefined || undefined}
          data-connection-logo="true"
        >
          <span data-connection-fill="true" />
        </ChairMark>
        <div class={styles.brandText}>
          <h1 data-connection-title="true">
            <Line>{t("common.weblounge")}</Line>
          </h1>
          <Line class={styles.summary}>{networkSummary(props.networks)}</Line>
        </div>
        <Show when={!lightsRowShown()}>{headerButtons()}</Show>
      </div>

      <Show
        when={switcherAvailable() && SWITCHER_LAUNCHER_VARIANT === "button"}
      >
        {switcherLauncher()}
      </Show>

      <Show when={connection().error} keyed>
        {(error) => (
          <ConnectionErrorStrip
            error={error}
            onAction={(networkId) => props.onRetryNetwork?.(networkId)}
          />
        )}
      </Show>

      <Show when={props.notificationPromptVisible}>
        <NotificationPrompt
          onDismiss={() => props.onDismissNotificationPrompt?.()}
          onTurnOn={() => props.onTurnOnNotifications?.()}
        />
      </Show>

      <nav
        aria-label={t("sidebar.navigation")}
        class={styles.navigation}
        data-command-scope="list"
      >
        <For each={props.networks}>
          {(network) => (
            <NetworkSection
              activeBufferId={props.activeBufferId}
              buffers={networkBuffers(network, props.buffers)}
              jumpHintsShown={jumpHintsHeld()}
              jumpSlotFor={(id) => jumpSlotsByBuffer().get(id)}
              network={network}
              onFocus={setRovingId}
              closeHandlerFor={closeHandler}
              onOpenBuffer={(buffer) => run("pane.show-buffer", buffer)}
              onOpenMenu={openMenu}
              onOpenServer={(buffer) => run("network.open-server", buffer)}
              registerElement={(id, element) => {
                if (id !== undefined) elements.set(id, element);
              }}
              rovingId={rovingId()}
              visibleBufferIds={props.visibleBufferIds}
            />
          )}
        </For>
      </nav>

      <ContextMenu
        label={t("sidebar.context_menu", { title: menu()?.title ?? "" })}
        onDismiss={() => setMenu(undefined)}
        request={menu()?.request}
        sections={[
          { id: "actions", items: menuItems(false) },
          notifySection(),
          { id: "leave", items: menuItems(true), tone: "danger" },
        ]}
      />
      <Show when={props.closedConversation} keyed>
        {(closed) => (
          <div class={styles.undoToast} role="status">
            <span>
              {t("sidebar.closed_conversation", { title: closed.title })}
            </span>
            <button onClick={closed.onUndo} type="button">
              {t("sidebar.undo")}
            </button>
          </div>
        )}
      </Show>
      <Show when={confirmation()} keyed>
        {(pending) => (
          <ConfirmationDialog
            explanation={t("sidebar.leave_explanation")}
            action={translate(pending.entry.command?.confirmation_action ?? "")}
            label={translate(pending.entry.command?.confirmation_prompt ?? "", {
              text: pending.title,
            })}
            message={translate(
              pending.entry.command?.confirmation_prompt ?? "",
              {
                text: pending.title,
              },
            )}
            onCancel={() => {
              setConfirmation(undefined);
              queueMicrotask(() =>
                pending.invoker.focus({ preventScroll: true }),
              );
            }}
            onConfirm={() => {
              props.registry.run(
                pending.entry.id,
                pending.context,
                "menu",
                true,
              );
              setConfirmation(undefined);
            }}
          />
        )}
      </Show>
    </aside>
  );
}

function isDestructive(entry: ActionEntry): boolean {
  return entry.command?.name === "close" || entry.command?.name === "part";
}

function networkSummary(networks: readonly NetworkProjection[]): string {
  const count = networks.length;
  return t(count === 1 ? "sidebar.network.one" : "sidebar.network.many", {
    count: String(count),
  });
}

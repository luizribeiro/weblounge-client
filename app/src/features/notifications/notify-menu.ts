import type {
  ActionContext,
  ActionId,
  ActionRegistry,
} from "../../actions/action-registry";
import { t } from "../../strings";
import type { ContextMenuItem, ContextMenuSection } from "../../ui/ContextMenu";
import { notifyStateIcon } from "./NotifyStateIcon";
import { levelMenuItems } from "./notify-presentation";

/** A channel's level choices, named `label`; empty for anything else or before its rules load. */
export function levelSection(
  registry: ActionRegistry,
  context: ActionContext,
  label: string,
): ContextMenuSection {
  const notify = context.currentNotify;
  return {
    id: "notify-level",
    label,
    items:
      notify === undefined || context.currentBufferKind !== "channel"
        ? []
        : levelMenuItems(notify, (notifyLevel) =>
            registry.run("notify.set-level", { ...context, notifyLevel }),
          ),
  };
}

/** Mute, or Unmute once muted; none while no rule is known. */
export function muteItems(
  registry: ActionRegistry,
  context: ActionContext,
): readonly ContextMenuItem[] {
  const muted = context.currentNotify?.muted;
  if (muted === undefined) return [];
  const id = muted ? "notify.unmute" : "notify.mute";
  if (registry.availability(id, context).state !== "available") return [];
  return [
    {
      id,
      label: t(muted ? "notify.unmute" : "notify.mute"),
      Icon: notifyActionIcon(id),
      onSelect: () => registry.run(id, context),
    },
  ];
}

/** The icon a notification action leads with in a menu. */
export function notifyActionIcon(id: ActionId) {
  if (id === "notify.mute") return notifyStateIcon("muted");
  if (id === "notify.unmute") return notifyStateIcon("every");
  return undefined;
}

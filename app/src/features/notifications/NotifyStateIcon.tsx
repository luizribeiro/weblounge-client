import type { Component } from "solid-js";
import { Dynamic } from "solid-js/web";
import { AtIcon } from "../../ui/icons/AtIcon";
import { BellIcon } from "../../ui/icons/BellIcon";
import { BellOffIcon } from "../../ui/icons/BellOffIcon";
import type { NotifyState } from "./notify-presentation";

type IconComponent = Component<{ readonly class?: string | undefined }>;

const icons = {
  every: BellIcon,
  mentions: AtIcon,
  muted: BellOffIcon,
  nothing: BellOffIcon,
} as const satisfies Record<NotifyState, IconComponent>;

export function notifyStateIcon(state: NotifyState): IconComponent {
  return icons[state];
}

export function NotifyStateIcon(props: {
  readonly state: NotifyState;
  readonly class?: string | undefined;
}) {
  return <Dynamic class={props.class} component={icons[props.state]} />;
}

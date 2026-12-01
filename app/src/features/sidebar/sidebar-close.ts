import type {
  ActionContext,
  ActionEntry,
  ActionRegistry,
} from "../../actions/action-registry";
import type { BufferProjection } from "../../engine/protocol";

export function focusAfterClose(
  orderedIds: readonly number[],
  closingId: number,
): number | undefined {
  const index = orderedIds.indexOf(closingId);
  if (index < 0) return orderedIds[0];
  return orderedIds[index + 1] ?? orderedIds[index - 1];
}

export function closesDirect(
  buffer: Pick<BufferProjection, "kind">,
  input: string,
): boolean {
  return buffer.kind === "direct" && /^\/(?:close|wc)\s*$/iu.test(input);
}

export function leaveEntry(
  registry: Pick<ActionRegistry, "channelMenu">,
  context: ActionContext,
): ActionEntry | undefined {
  return registry
    .channelMenu(context)
    .find((entry) => entry.command?.name === "part");
}

import type { EngineClient } from "../../engine/EngineClient";
import type {
  CommandResult,
  EngineClientMessage,
  EngineRequestEnvelope,
} from "../../engine/protocol";

type Reply = (request: EngineRequestEnvelope) => Promise<CommandResult>;

const accept: Reply = (request) =>
  Promise.resolve({ type: "command_result", id: request.id });

/** An engine client that records requests and lets a test emit engine messages. */
export function fakeEngineClient(reply: Reply = accept) {
  const listeners = new Set<(message: EngineClientMessage) => void>();
  const sent: EngineRequestEnvelope[] = [];
  const client: Pick<EngineClient, "subscribe" | "send"> = {
    subscribe(listener: (message: EngineClientMessage) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send(request: EngineRequestEnvelope): Promise<CommandResult> {
      sent.push(request);
      return reply(request);
    },
  };
  const emit = (message: EngineClientMessage) => {
    for (const listener of listeners) listener(message);
  };
  return { client: client as EngineClient, emit, sent };
}

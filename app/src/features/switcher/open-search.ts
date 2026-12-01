import { type Accessor, createSignal } from "solid-js";
import type { OpenRow } from "../../engine/generated/OpenRow";
import type { OpenScope } from "../../engine/generated/OpenScope";
import type {
  EngineClientMessage,
  EngineRequestEnvelope,
} from "../../engine/protocol";

export interface OpenResults {
  readonly query: string;
  readonly rows: readonly OpenRow[];
  readonly pending: boolean;
}

export interface OpenSearch {
  /**
   * The rows answering the latest search. Until it is answered, and while a lookup could still add
   * rows to an empty answer, the rows shown before stay, pending, so the list doesn't flash empty
   * between keystrokes.
   */
  readonly results: Accessor<OpenResults | undefined>;
  search(networkId: number, query: string, scope: OpenScope): void;
  close(): void;
}

export interface OpenSearchHost extends OpenSearch {
  handle(message: EngineClientMessage): void;
}

interface SearchRequest {
  readonly id: string;
  readonly networkId: number;
  readonly query: string;
  readonly scope: OpenScope;
}

export function createOpenSearch(
  send: (envelope: EngineRequestEnvelope) => void,
  newId: () => string = () => crypto.randomUUID(),
): OpenSearchHost {
  const [results, setResults] = createSignal<OpenResults>();
  let current: SearchRequest | undefined;
  const ask = (networkId: number, query: string, scope: OpenScope) => {
    if (current?.networkId !== networkId || current.scope !== scope)
      setResults(undefined);
    else setResults((shown) => shown && { ...shown, pending: true });
    current = { id: newId(), networkId, query, scope };
    send({
      id: current.id,
      request: { type: "search_open", network_id: networkId, query, scope },
    });
  };
  return {
    results,
    search: ask,
    close() {
      current = undefined;
      setResults(undefined);
    },
    handle(message) {
      if (current === undefined) return;
      if (
        message.type === "open_results" &&
        message.command_id === current.id
      ) {
        setResults((shown) => ({
          query: message.query,
          rows:
            message.rows.length === 0 && message.pending
              ? (shown?.rows ?? [])
              : message.rows,
          pending: message.pending,
        }));
      } else if (
        message.type === "open_sources_changed" &&
        message.network_id === current.networkId
      ) {
        ask(current.networkId, current.query, current.scope);
      }
    },
  };
}

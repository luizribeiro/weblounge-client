import {
  createEvent,
  fireEvent,
  render,
  screen,
} from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";
import type {
  BufferProjection,
  MessageProjection,
} from "../../engine/protocol";
import { MessageList } from "../../features/conversation/MessageList";
import { observeTouchMoveLock } from "../../platform/touch-move-lock";
import { MobileChatRow } from "./MobileChatRow";
import { mobileRowRevealWidth } from "./mobile-row-swipe";

afterEach(() => vi.useRealTimers());

const lastMessage: MessageProjection = {
  id: 8,
  author: "mel",
  text: "See you there",
  kind: "text",
  bot: false,
  authorship: "other",
  nick_color_index: 0,
  highlighted: true,
  delivery: "received",
  local_send_id: null,
  server_ids: ["eight"],
  server_time_ms: 1_700_000_000_000,
  received_at_ms: 1_700_000_000_000,
};

function buffer(overrides: Partial<BufferProjection> = {}): BufferProjection {
  return {
    id: 2,
    network_id: 2,
    sync_state: "synced" as const,
    kind: "channel",
    title: "#garden",
    draft_key: "garden",
    topic: null,
    unread: 3,
    mentions: 1,
    last_message: lastMessage,
    preview: "mel: See you there",
    ...overrides,
  };
}

it("renders preview, non-default network, time, and mention badge", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer()}
      networkLabel="Libera"
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));

  expect(screen.getByText("Libera")).toBeVisible();
  expect(screen.getByText("mel: See you there")).toBeVisible();
  expect(
    screen.getByLabelText("3 unread, including mentions"),
  ).toHaveTextContent("3");
  expect(document.querySelector("time")).toBeInTheDocument();
});

it("renders cached activity without a live message", () => {
  const activity = lastMessage.server_time_ms ?? lastMessage.received_at_ms;
  const { last_message: _, ...cachedBuffer } = buffer({
    last_activity_ms: activity,
    preview: "mel: See you there",
  });
  render(() => (
    <MobileChatRow buffer={cachedBuffer} onOpen={vi.fn()} previews={true} />
  ));

  expect(document.querySelector("time")).toHaveTextContent(
    new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(activity),
  );
});

it("omits the default network label and shows the unread count", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer({ mentions: 0 })}
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));

  expect(screen.queryByText("Libera")).not.toBeInTheDocument();
  expect(screen.getByLabelText("3 unread")).toBeVisible();
  expect(screen.getByLabelText("3 unread")).toHaveTextContent("3");
});

it("sizes avatar text from density and colours direct initials by nick", () => {
  const { container } = render(() => (
    <MobileChatRow
      buffer={buffer({
        kind: "direct",
        title: "mel",
        nick_color_index: 7,
      })}
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));

  const avatar = container.querySelector<HTMLElement>(
    "[data-nick-color-index='7']",
  );
  expect(avatar).toHaveTextContent("M");
  expect(avatar).toHaveStyle({ color: "var(--wl-nick-1)" });
});

it.each([
  ["an online person", { peer_presence: "online" }, "[data-presence-dot]"],
  ["an offline person", { peer_presence: "offline" }, "[data-presence-dot]"],
  ["a bot", { peer_bot: true, peer_presence: "away" }, "[data-peer-bot]"],
] as const)(
  "marks %s's presence on the corner of the DM avatar",
  (_, overrides, mark) => {
    const { container } = render(() => (
      <MobileChatRow
        buffer={buffer({
          kind: "direct",
          title: "mel",
          nick_color_index: 3,
          ...overrides,
        })}
        onOpen={vi.fn()}
        onPressStart={() => {}}
        previews={true}
      />
    ));

    const avatar = container.querySelector("[data-nick-color-index='3']");
    expect(avatar).toHaveTextContent("M");
    expect(
      avatar?.querySelector(`[data-mobile-presence] ${mark}`),
    ).toHaveAttribute("data-presence", overrides.peer_presence);
  },
);

it.each([
  ["a person of unknown presence", buffer({ kind: "direct", title: "mel" })],
  ["a channel", buffer()],
])("puts no presence mark on %s", (_, row) => {
  const { container } = render(() => (
    <MobileChatRow
      buffer={row}
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));

  expect(container.querySelector("[data-mobile-presence]")).toBeNull();
});

it("uses the same locale time in chat previews and message rows", () => {
  const { container } = render(() => (
    <>
      <MobileChatRow
        buffer={buffer()}
        onOpen={vi.fn()}
        onPressStart={() => {}}
        previews={true}
      />
      <MessageList messages={[lastMessage]} />
    </>
  ));

  const times = [...container.querySelectorAll("time")].map(
    (time) => time.textContent,
  );
  expect(times).toHaveLength(2);
  expect(times[0]).toBe(times[1]);
});

it("omits the peer name from direct previews and labels own messages", () => {
  const direct = buffer({
    kind: "direct",
    title: "mel",
    preview: "See you there",
  });
  const { unmount } = render(() => (
    <MobileChatRow
      buffer={direct}
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));

  expect(screen.getByText("See you there")).toBeVisible();
  expect(screen.queryByText("mel: See you there")).not.toBeInTheDocument();
  unmount();
  render(() => (
    <MobileChatRow
      buffer={{
        ...direct,
        last_message: { ...lastMessage, author: "me", authorship: "own" },
        preview: "You: See you there",
      }}
      onOpen={vi.fn()}
      onPressStart={() => {}}
      previews={true}
    />
  ));
  expect(screen.getByText("You: See you there")).toBeVisible();
});

it("keeps a long message's full text unique to the conversation", () => {
  const text =
    "A deliberately long mobile message wraps beneath itself instead of reserving desktop columns on this narrow screen.";
  const message = { ...lastMessage, text };
  render(() => (
    <>
      <MobileChatRow
        buffer={buffer({
          kind: "direct",
          title: "mel",
          last_message: message,
          preview: `${[...text].slice(0, 80).join("")}…`,
        })}
        onOpen={vi.fn()}
        onPressStart={() => {}}
        previews={true}
      />
      <MessageList messages={[message]} />
    </>
  ));

  expect(screen.getAllByText(text, { exact: true })).toHaveLength(1);
  expect(
    screen.getByText(/A deliberately long mobile message.*…/u),
  ).toBeVisible();
});

it("reveals row actions and runs Mark as read", () => {
  const markRead = vi.fn();
  const Harness = () => {
    const [revealed, setRevealed] = createSignal(false);
    return (
      <MobileChatRow
        buffer={buffer()}
        onMarkRead={markRead}
        onOpen={vi.fn()}
        onReset={() => setRevealed(false)}
        onReveal={() => setRevealed(true)}
        previews={true}
        revealed={revealed()}
      />
    );
  };
  const { container } = render(Harness);
  const wrapper = mobileRowWrapper(container);

  fireEvent.pointerDown(wrapper, pointer(300, 100, 0));
  fireEvent.pointerMove(wrapper, pointer(230, 101, 100));
  fireEvent.pointerUp(wrapper, pointer(230, 101, 150));

  expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
  expect(screen.getByRole("button", { name: "Read" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Read" }));
  expect(markRead).toHaveBeenCalledOnce();
  expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
});

it("reveals actions after a short flick that lifts where it last moved", () => {
  const { container } = render(() => (
    <MobileChatRow buffer={buffer()} onOpen={vi.fn()} previews={true} />
  ));
  const wrapper = mobileRowWrapper(container);

  timedPointer(wrapper, "pointerDown", pointer(300, 100, 0));
  timedPointer(wrapper, "pointerMove", pointer(288, 102, 16));
  timedPointer(wrapper, "pointerMove", pointer(272, 104, 32));
  timedPointer(wrapper, "pointerMove", pointer(255, 106, 48));
  timedPointer(wrapper, "pointerUp", pointer(255, 106, 56));

  expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
});

const gestureEnds = {
  pointerup: (wrapper: HTMLElement) =>
    fireEvent.pointerUp(wrapper, pointer(286, 106, 24)),
  pointercancel: (wrapper: HTMLElement) =>
    fireEvent.pointerCancel(wrapper, pointer(286, 106, 24)),
  "lost capture": (wrapper: HTMLElement) =>
    fireEvent.lostPointerCapture(wrapper, pointer(286, 106, 24)),
  "hidden page": () => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
  },
} as const;

it.each(Object.entries(gestureEnds))(
  "claims a drag's touchmove until its %s",
  (_, end) => {
    const { container } = render(() => (
      <MobileChatRow buffer={buffer()} onOpen={vi.fn()} previews={true} />
    ));
    const wrapper = mobileRowWrapper(container);
    const row = screen.getByRole("button", { name: /^#garden,/u });
    const stop = observeTouchMoveLock(document.documentElement, window);
    try {
      row.dispatchEvent(touch("touchstart", row, 300, 100));
      fireEvent.pointerDown(wrapper, pointer(300, 100, 0));
      fireEvent.pointerMove(wrapper, pointer(286, 106, 16));
      const claimed = touch("touchmove", row, 286, 106);
      row.dispatchEvent(claimed);
      end(wrapper);
      row.dispatchEvent(touch("touchstart", row, 300, 100));
      const released = touch("touchmove", row, 296, 140);
      row.dispatchEvent(released);

      expect(claimed.defaultPrevented).toBe(true);
      expect(released.defaultPrevented).toBe(false);
    } finally {
      stop();
    }
  },
);

it("lets a tap on a revealed action reach that action", () => {
  const close = vi.fn();
  const Harness = () => {
    const [revealed, setRevealed] = createSignal(true);
    return (
      <MobileChatRow
        buffer={buffer({ kind: "direct", title: "mel" })}
        onOpen={vi.fn()}
        onRequestClose={close}
        onReset={() => setRevealed(false)}
        onReveal={() => setRevealed(true)}
        previews={true}
        revealed={revealed()}
      />
    );
  };
  const { container } = render(Harness);
  const wrapper = mobileRowWrapper(container);
  const action = screen.getByRole("button", { name: "Close" });

  fireEvent.pointerDown(action, pointer(340, 120, 0));
  fireEvent.pointerUp(action, pointer(340, 120, 60));
  expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
  fireEvent.click(action);

  expect(close).toHaveBeenCalledOnce();
  expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
});

it("closes revealed actions on a tap on the row without opening it", () => {
  const open = vi.fn();
  const { container } = render(() => (
    <MobileChatRow
      buffer={buffer()}
      onOpen={open}
      previews={true}
      revealed={true}
    />
  ));
  const wrapper = mobileRowWrapper(container);
  const row = screen.getByRole("button", { name: /^#garden,/u });

  fireEvent.pointerDown(row, pointer(100, 120, 0));
  fireEvent.pointerUp(row, pointer(100, 120, 60));
  fireEvent.click(row);

  expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
  expect(open).not.toHaveBeenCalled();
});

it.each([
  ["direct", "mel", "Close"],
  ["channel", "#garden", "Leave"],
] as const)(
  "only reveals a %s row's actions after a full fast swipe",
  (kind, title, action) => {
    const close = vi.fn();
    const Harness = () => {
      const [revealed, setRevealed] = createSignal(false);
      return (
        <MobileChatRow
          buffer={buffer({ kind, title })}
          onOpen={vi.fn()}
          onRequestClose={close}
          onReset={() => setRevealed(false)}
          onReveal={() => setRevealed(true)}
          previews={true}
          revealed={revealed()}
        />
      );
    };
    const { container } = render(Harness);
    const wrapper = mobileRowWrapper(container);

    timedPointer(wrapper, "pointerDown", pointer(390, 100, 0));
    timedPointer(wrapper, "pointerMove", pointer(200, 100, 16));
    timedPointer(wrapper, "pointerMove", pointer(10, 100, 32));
    timedPointer(wrapper, "pointerUp", pointer(10, 100, 40));

    expect(close).not.toHaveBeenCalled();
    expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
    expect(wrapper.style.getPropertyValue("--wl-mobile-row-offset")).toBe(
      `${mobileRowRevealWidth(2)}px`,
    );
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(close).toHaveBeenCalledOnce();
  },
);

it("opens the action sheet after an unmoved long press", () => {
  vi.useFakeTimers();
  const actions = vi.fn();
  const open = vi.fn();
  const { container } = render(() => (
    <MobileChatRow
      buffer={buffer()}
      onOpen={open}
      onRequestActions={actions}
      previews={true}
    />
  ));
  const wrapper = mobileRowWrapper(container);

  fireEvent.pointerDown(wrapper, pointer(200, 100, 0));
  vi.advanceTimersByTime(500);
  fireEvent.click(screen.getByRole("button", { name: /^#garden,/u }));

  expect(actions).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
});

function mobileRowWrapper(container: HTMLElement): HTMLDivElement {
  const wrapper = container.querySelector<HTMLDivElement>(
    "[data-mobile-row-wrapper]",
  );
  if (wrapper === null) throw new Error("mobile row wrapper missing");
  vi.spyOn(wrapper, "getBoundingClientRect").mockReturnValue({
    bottom: 164,
    height: 64,
    left: 0,
    right: 400,
    top: 100,
    width: 400,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  });
  return wrapper;
}

function pointer(clientX: number, clientY: number, timeStamp: number) {
  return {
    button: 0,
    clientX,
    clientY,
    isPrimary: true,
    pointerId: 1,
    timeStamp,
  };
}

function timedPointer(
  target: HTMLElement,
  type: "pointerDown" | "pointerMove" | "pointerUp",
  init: ReturnType<typeof pointer>,
) {
  const event = createEvent[type](target, init);
  Object.defineProperty(event, "timeStamp", { value: init.timeStamp });
  fireEvent(target, event);
}

function touch(
  type: "touchstart" | "touchmove",
  target: Element,
  clientX: number,
  clientY: number,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", {
    value: [{ clientX, clientY, identifier: 1, target }],
  });
  return event;
}

it("dims a muted row with a crossed-out bell and a quiet count", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer({
        title: "#random",
        unread: 31,
        mentions: 0,
        quiet: true,
        notify: {
          conversation: { kind: "channel", name: "#test" },
          effective: "every",
          set: null,
          network: "every",
          muted: true,
        },
      })}
      onOpen={vi.fn()}
      previews={true}
    />
  ));

  const row = screen.getByRole("button", { name: "#random, 31 unread, muted" });
  expect(row).toHaveAttribute("data-notify-mark", "muted");
  expect(row.querySelector("[data-icon='bell-off']")).toBeInTheDocument();
  expect(screen.getByLabelText("31 unread, muted")).toHaveAttribute(
    "data-badge-kind",
    "quiet",
  );
});

it("keeps the mention badge on a muted channel that mentions you", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer({
        title: "#random",
        unread: 4,
        mentions: 1,
        notify: {
          conversation: { kind: "channel", name: "#test" },
          effective: "every",
          set: null,
          network: "every",
          muted: true,
        },
      })}
      onOpen={vi.fn()}
      previews={true}
    />
  ));

  expect(
    screen.getByRole("button", {
      name: "#random, 4 unread, including mentions, muted",
    }),
  ).toHaveAttribute("data-notify-mark", "muted");
  expect(screen.getByLabelText("4 unread, including mentions")).toHaveAttribute(
    "data-badge-kind",
    "mention",
  );
});

it("marks a channel on Mentions only with @", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer({
        title: "#ops",
        unread: 0,
        mentions: 0,
        notify: {
          conversation: { kind: "channel", name: "#test" },
          effective: "mentions",
          set: "mentions",
          network: "every",
          muted: false,
        },
      })}
      onOpen={vi.fn()}
      previews={true}
    />
  ));

  const row = screen.getByRole("button", { name: "#ops, mentions only" });
  expect(row.querySelector("[data-icon='at']")).toBeInTheDocument();
});

it("shows no mark while a channel follows its network", () => {
  render(() => (
    <MobileChatRow
      buffer={buffer({
        unread: 0,
        mentions: 0,
        notify: {
          conversation: { kind: "channel", name: "#test" },
          effective: "mentions",
          set: null,
          network: "mentions",
          muted: false,
        },
      })}
      onOpen={vi.fn()}
      previews={true}
    />
  ));

  const row = screen.getByRole("button", { name: "#garden" });
  expect(row).not.toHaveAttribute("data-notify-mark");
  expect(row.querySelector("[data-icon]")).not.toBeInTheDocument();
});

it.each([
  [false, "Mute"],
  [true, "Unmute"],
] as const)(
  "reveals three actions and closes after tapping the middle one (muted: %s)",
  (muted, action) => {
    const toggleMute = vi.fn();
    const Harness = () => {
      const [revealed, setRevealed] = createSignal(false);
      return (
        <MobileChatRow
          buffer={buffer({
            notify: {
              conversation: { kind: "channel", name: "#test" },
              effective: "every",
              set: null,
              network: "every",
              muted,
            },
          })}
          onOpen={vi.fn()}
          onReset={() => setRevealed(false)}
          onReveal={() => setRevealed(true)}
          onToggleMute={toggleMute}
          previews={true}
          revealed={revealed()}
        />
      );
    };
    const { container } = render(Harness);
    const wrapper = mobileRowWrapper(container);

    fireEvent.pointerDown(wrapper, pointer(390, 100, 0));
    fireEvent.pointerMove(wrapper, pointer(10, 101, 100));
    fireEvent.pointerUp(wrapper, pointer(10, 101, 150));

    expect(wrapper).toHaveAttribute("data-swipe-state", "revealed");
    expect(wrapper.style.getPropertyValue("--wl-mobile-row-offset")).toBe(
      `${mobileRowRevealWidth(3)}px`,
    );
    expect(
      [...wrapper.querySelectorAll("[data-swipe-action]")].map(
        (button) => button.textContent,
      ),
    ).toEqual(["Read", action, "Leave"]);
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(toggleMute).toHaveBeenCalledOnce();
    expect(wrapper).toHaveAttribute("data-swipe-state", "closed");
  },
);

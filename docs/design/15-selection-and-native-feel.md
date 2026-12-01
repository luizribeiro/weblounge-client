# 15 — Selection and native feel

Status: milestone 2 foundation; platform-environment addendum approved by Luiz on 2026-10-30.

## Problem

The DOM must retain useful text selection and native editing while the application shell behaves
like app chrome. Browser defaults make those goals conflict: selection can cross controls, copied
DOM text includes presentation, and context menus, dragging, focus flashes, overscroll, and idle
animation expose the webview.

This foundation supplies opt-in content selection, structural truncation, one context-surface
registry, data-driven copy, motion tokens, and a reusable browser audit. It does not build menus or
the final message UI.

## Selection and copy

Chrome is non-selectable by default. Chrome includes sidebars, channel and member rows, tab bars,
headers, buttons, badges, settings labels, form labels, timestamps, delivery state, and composer
buttons. Content opts in only through `Selectable`: message text, topic cards, server-log lines, code
blocks, and link previews. Inputs and editable controls retain their native selection behavior.
Each message row is a selection boundary in structure; its chrome remains outside `Selectable`.
The message list owns cross-row selection, so a drag can include adjacent content rows but cannot
spill into the surrounding header, composer, or sidebar.

The message list handles `copy` when a non-collapsed selection intersects its registered rows. It
maps the selection's start and end to rows. An endpoint row the selection reaches without selecting
any of its text does not count: WebKit's triple-click ends at offset 0 of the next row, and that row
must not be copied.

- **One row** (Luiz, 2026-11-17): a selection inside one row's `Selectable` text copies exactly
  the selected text as `text/plain`, with its newlines kept and no `[time] <nick>` prefix. The list
  writes the selection's text clamped to that row's `Selectable` content (a `Range` over the
  `white-space: pre-wrap` text, so newlines survive in every engine) rather than leaving native
  copy, which would add `text/html`. A double-clicked word copies that word; a triple-click, or any
  selection of a whole row's text, copies the bare text. This applies to any row kind with
  `Selectable` text (messages, actions, system lines).
- **Several rows**: the list takes the rows between the remaining endpoints, inclusive, from
  message data and writes one log line per row; it never serializes `innerText` or cloned DOM for
  this case. While a selection spans two
  or more rows, those rows' message time and nick paint with the `::selection` tokens, so the
  attribution that will be copied looks selected. The time and nick stay outside `Selectable`
  (they are chrome and keep `user-select: none`); the list derives the spanned row range on
  `selectionchange` and each rendered row in that range gets `data-copy-selected`, so a row
  virtualised in during the selection paints the same way. Action rows have no time or nick
  column (their `* nick` is already `Selectable`), and dividers have nothing to paint.

The pure model is:

```ts
export type CopyRow =
  | { readonly kind: "message"; readonly time: Date; readonly author: string; readonly text: string }
  | { readonly kind: "action"; readonly author: string; readonly text: string }
  | { readonly kind: "day-divider"; readonly label: string };

serializeCopyRows(rows: readonly CopyRow[]): string;
```

Messages, including mentions, serialize as `[22:01] <luiz> text`; actions as
`* tomo is grabbing coffee`; dividers as `--- Today ---`. Newlines inside a message flatten to
spaces only in these log lines. The initial debug view derives
message rows from `MessageProjection`; final message rows will carry their already-derived display
kind from the engine. An empty range leaves native copy alone. Copying an input always remains
native.

Desktop message and action rows also offer **Copy text** (Luiz, 2026-11-17) in the row's More (⋯)
menu and the app's row right-click menu (a `chrome` context surface, see below), for every
message, own or not. It writes the whole message text, plain, with
newlines kept, the same text the phone sheet's Copy text writes. Delete message stays below it, for
own messages only.

A drag that starts on a link inside message text selects text. Base CSS already turns link dragging
off, but WebKit (Safari, the Mac app) never starts a selection from a press on an `a[href]`, so
there a plain primary mouse press (no modifier keys) on a message link removes its `href` until the
press ends (release, cancel, blur, hidden page, or a move showing the button already up after a
release outside the window), with `role="link"` meanwhile so assistive technology still sees a
link. The click that follows still opens the link. Chromium selects from links already and opens a link only
if it had its `href` when pressed, so it is left alone.

The phone is unchanged by this decision: long press opens the sheet and its Copy text copies the
whole message; there is no in-place selection, Select text mode or Copy link there.

## Context surfaces

One `ContextMenuRegistry` maps registered elements to a closed surface kind (`chrome`,
`selectable`, or `input`) plus an optional command context. A single root `contextmenu` handler
resolves the composed path. It permits the browser menu only for selectable content, inputs,
textareas, selects, and editable controls; otherwise it calls `preventDefault`. `Selectable`
registers itself, and feature roots register their chrome. Future menus add typed menu providers to
the same records and dispatch command IDs through subsystem 14's registry; they do not add local
right-click handlers. Tauri later replaces presentation with native menus while retaining the
same surface and command resolution.

## Browser-default contract

The global stylesheet is intentionally small; component appearance remains in CSS Modules per
subsystem 08.

| Web default | Concrete default |
|---|---|
| Selection and I-beam | App root uses `user-select: none` and `cursor: default`; `Selectable` and editable controls opt into text selection/cursor. |
| Tap highlight and touch callout | Clear `-webkit-tap-highlight-color` and disable callout on chrome; restore callout for selectable/editable content. |
| Mouse focus flash | Suppress ordinary outlines and restore the token-driven ring only with `:focus-visible`. |
| Image/link drag | Chrome assets set `draggable={false}` and base CSS disables WebKit user drag; a root `dragstart` fallback rejects chrome drags. |
| Rubber-band and pull-to-refresh | `html`, `body`, root, and app shell fill the viewport, do not page-scroll, and use `overscroll-behavior: none`; lists own scrolling. |
| Mobile input zoom | Editable controls compute to at least `16px` under root `data-input="touch"`. |
| Font layout shift | Task 4 self-hosts and preloads subsets with metric-matched fallbacks or `size-adjust`; the foundation uses the system stack and the audit observes font readiness. |
| Accidental zoom suppression | The app shell fixes page scale at 1, uses `touch-action: pan-x pan-y`, and cancels WebKit gesture events. Text size remains accessible through inherited rem/root scaling; future media viewers may opt into local pinch zoom. |

Raw fallback geometry exists only until task 4 emits the full theme/density token sets and is
marked there. No raw colour is introduced.

## Motion tokens

Motion is a global semantic token layer owned by subsystem 08, not by individual themes:

```css
--wl-motion-push-in: 280ms;
--wl-motion-pop: 280ms;
--wl-motion-drawer-open: 340ms;
--wl-motion-drawer-close: 260ms;
--wl-motion-fade: 200ms;
--wl-motion-preview-fade: 420ms;
--wl-motion-drawer-curve: cubic-bezier(0.2, 0.9, 0.25, 1);
--wl-motion-pop-curve: cubic-bezier(0.25, 0.46, 0.45, 0.94);
--wl-motion-push-curve: cubic-bezier(0.2, 0.9, 0.25, 1);
--wl-motion-standard-curve: cubic-bezier(0.2, 0.8, 0.2, 1);
```

Components may transition only `transform` and `opacity`. Under `prefers-reduced-motion: reduce`,
every duration token (any token whose value is in `ms`) becomes `0ms`; components do not add
independent media queries or timers.
Drawers use the drawer curve (fast start, soft settle) for their panel, scrim, and drag return;
forward-pushed mobile screens use the push curve. Tap-Back and a released swipe-back use the same
pop token and gentler-starting pop curve. A released swipe continues from the finger with the pop
duration multiplied by its remaining-distance fraction, which preserves the full pop's speed; a
fast flick may shorten that duration but can never lengthen it. Other motion uses the standard
curve. Drawers move with state-driven CSS transitions:
the panel mounts at its off-screen offset with the scrim transparent, the open state is set two
animation frames later so the start state is painted, and closing transitions back to the same
offset. One offset variable drives both the panel transform and the scrim opacity, so a drag and the
transition that takes over on release share the same position. The panel's shadow is a static
`box-shadow`, and `will-change: transform` applies only while it moves. A drawer moves focus into
itself with `preventScroll`, because focusing an off-screen field scrolls the clipped shell and drags
the conversation sideways; the mobile drawer focuses no field, so it never raises the keyboard.

## Focus policy (Luiz, 2026-10-29)

**Desktop: typing almost always reaches the composer.**
- A printable key with no modifier pressed while focus is on app chrome (sidebar, message list, header buttons) goes to the composer and isn't lost. Not when another text input is focused (switcher, search, settings, member filter) or a dialog is open, and never for navigation keys (arrows, Tab, Space/Enter on a focused control), so keyboard and screen-reader users aren't hijacked.
- Focus returns to the composer after: switching buffers (click, Alt+↑/↓, switcher), closing a popup, the switcher, settings or a confirmation, sending or cancelling, and opening a DM from the member list.
- Every confirmation opens with focus on its action, destructive or not, so Enter accepts it and Escape cancels it. Enter presses another button only once Tab has moved focus there, and a held Enter doesn't repeat. On touch, a confirmation above the composer leaves focus in the composer (below).
- The exception is a confirmation that would send a secret to someone else, today only the upload password question (design 31 U1): it opens on Cancel, so Enter declines. Leaving or deleting changes only your own membership or messages; a password released to another host hands someone else your account and can't be taken back, so it takes a deliberate click or Tab.
- A narrow-desktop sidebar or member drawer returns focus to the composer after channel selection,
  Escape, or scrim dismissal. Resizing between inline and drawer presentation does not move focus
  unless it closes the active drawer.
- Selecting and copying text in the message list stays possible; typing afterwards still goes to the composer.

**Mobile: never open the keyboard unless the user asked.**
- Opening a chat doesn't focus the composer (iOS Messages behaviour); tapping the composer does.
- Once open, the keyboard stays open across composer interactions: tapping a suggestion, Send, the inline confirmation, inserting a newline. Their controls must not take focus from the composer.
- Scrolling the conversation keeps the keyboard up; dragging down past the composer dismisses it interactively where the platform allows it smoothly, otherwise tapping the conversation dismisses it.
- Leaving the chat (back, swipe-back, opening the members drawer) closes the keyboard; coming back doesn't reopen it.

## Transient surfaces

| Surface | Appears | Leaves | Keeps focus | Must not move |
|---|---|---|---|---|
| Suggestions popup | fade + 4px rise, ≤120ms | fade ≤120ms | composer | message list, composer |
| On-screen keyboard | platform-matched transform animation after final geometry (VirtualKeyboard API on Chromium, `visualViewport` on iOS) | starts after focus remains outside keyboard fields for one frame; final geometry commits after motion | composer while open | header, message list bottom anchor |
| Member/sidebar drawer | `drawer-open` slide from its owned edge, scrim fading in as the same motion | `drawer-close` slide back; presents the fully off-screen endpoint after the panel's `transitionend`, then unmounts | desktop: drawer filter while open, composer after dismissal; mobile: the drawer, no field | conversation underneath |
| Inline confirmation | fade ≤120ms above the composer | fade | its primary button; composer afterwards | message list |
| Swipe-back | follows the finger; completes or eases back | | — | — |
| New-messages button | fade | fade | — | message list scroll position |

All of them: opaque surfaces from theme tokens with the overlay shadow, transform/opacity only, nothing under reduced motion, no layout shift, no empty-state flicker while results update.

### Phone conversation actions (Luiz, 2026-11-10)

The Chats list owns one horizontal row gesture at a time. A left drag first passes an axis-lock
threshold; vertical intent abandons the row gesture without cancelling list scrolling. Once
horizontal intent wins, the row follows the pointer over two trailing 74px actions: Mark as read
and Close for a direct conversation, or Mark as read and Leave for a channel. The row stops when
both actions are showing, however far or fast the finger travels, so no drag suggests it will do
more. Releasing after a short deliberate drag or a left flick settles the row open with the actions
showing. A swipe never closes or leaves a conversation (F55, Luiz 2026-11-23): only a tap on Close
or Leave does, so a long swipe cannot drop a conversation by accident. A tap elsewhere on the row,
or a drag back to the right, closes the row. Pointer cancellation, lost capture, visibility loss,
filtering, or another row gesture returns the row to a stable closed or revealed endpoint. The
gesture never claims a rightward leading-edge drag, preserving Safari's navigation gesture.

A long press that remains inside the movement threshold opens a modal action sheet with the same
available actions. Context-menu and keyboard-menu invocation open that sheet too, providing the
assistive-technology and hardware-keyboard route without allowing the browser callout. The selected
row is repeated above the sheet so its target remains unambiguous. The channel title opens a details
sheet with Members and Leave channel; the existing members button remains a direct route to the
member drawer.

These surfaces dispatch existing paths only. Mark as read advances through the target buffer's
newest committed message. Closing a direct conversation submits `/close`, returns an open phone
chat to Chats, and shows the existing six-second Undo behavior. Leave submits `/part` only after the
shared confirmation dialog. The engine remains the sole owner of read markers, notification
cleanup, direct-conversation tombstones, PART, and peer-message reopening.

The row gesture is a pure state machine covered at its axis, reveal, stop-at-the-actions,
cancellation, and vertical-scroll boundaries. Built-app phone coverage runs in Chromium and WebKit
for reveal, a full fast swipe that only opens the row, direct close and Undo, long press, confirmed
channel Leave from both sheets, and retained vertical scrolling. Every visible surface keeps the
native-feel idle, hidden-page, callout, and selection audits green.

The mirrored desktop sidebar/member drawers and the mobile member drawer are one primitive with a
typed edge (`"left" | "right"`), not separate transition or focus implementations. Platform
capabilities, safe-area values, and reduced-motion state arrive through subsystem 09's root
contract; transient surfaces never call media, viewport, user-agent, or safe-area APIs directly.

### Notices

The app owns one transient notice at a time. A newer notice replaces the current one; notices are
never queued, persisted, or collected in a notification centre. The typed UI entry point accepts a
localized message key and values, a `neutral` or `error` tone, and an optional action whose label is
also a message key and whose behavior is an action-registry ID. Engine-originated notices use the
same `Notice { key, values, tone, action? }` protocol event. Neither boundary accepts display text
or callback functions.

The toast is a polite live region and never steals focus. It appears above the focused pane's
composer on desktop and above the composer or tab bar on mobile, inside safe-area insets. It uses
theme, spacing, radius, shadow, and motion tokens only. It auto-dismisses after six seconds of
unpaused time; pointer hover and focus within it pause the remaining duration. Its action runs once
through the existing registry and dismisses it. Reduced motion removes the fade.

A send that fails after its direct-message buffer was closed emits an error notice with the
recipient as a localization value and an Open action. Open restores the retained buffer identity,
where the failed row remains available for Retry. The engine still owns send state and hidden DM
identity; the toast owns only presentation, timing, announcement, and action dispatch.

Progress notices, priorities, stacking, queues, persistence, and a notification centre are out of
scope. Persistent connection state, command replies, and inline composer validation keep their
existing dedicated surfaces.

## Primitives

`app/src/ui/Selectable.tsx` is the only content-selection opt-in. It renders a semantic wrapper,
marks the context surface, and applies its CSS Module. `app/src/ui/Line.tsx` renders one structural
line with `min-width: 0`, hidden overflow, no wrapping, and ellipsis. It is used for every name,
topic, time, status, and label slot rather than copying declarations into features. Neither
primitive owns theme, density, message semantics, or copy formatting.

## Audit and waste checks

`nativeFeelAudit(page)` runs against the built app in Playwright and is part of `nix flake check`.
It asserts:

- every audited descendant outside `Selectable` or an editable control computes to
  `user-select: none`, and chrome never computes to a text cursor;
- chrome right-click is prevented while selectable text right-click is not;
- a pointer selection across two rows stays in the list and its `copy` payload is IRC-style text,
  with those rows' time and nick painted as selected;
- chrome images and links are not draggable;
- cumulative layout shift stays at or below `0.01` through `document.fonts.ready`;
- an instrumented five-second idle window executes no app `requestAnimationFrame`, timeout, or
  interval callbacks after startup settles, and no interval is registered unless its call site is
  allow-listed with a reason (network callbacks are outside those APIs and therefore exempt);
- while visibility is emulated as hidden, a second Ergo client can deliver messages without
  mutating the message-list DOM; becoming visible causes one batched catch-up mutation.
- under injected safe-area profiles, every visible interactive or textual rectangle stays within
  the left/right safe content bounds, header content begins at or below the top inset, and the
  active composer, tab bar, or drawer bottom ends at the viewport minus the bottom inset (within
  one CSS pixel).

The timer instrumentation is installed before app code. It counts timeout and animation-frame
callbacks and records every interval registration as well as its callbacks.
Tests use bounded waits rather than app polling. The hidden test uses the real local Ergo fixture
because only a real worker event proves that engine state continues while rendering pauses.

## Boundaries

This subsystem owns selection opt-in, line truncation, browser-default policy, context-surface
registration, copy serialization/adaptation, motion variables, and the native-feel audit. Feature
components own row data and semantic markup. Subsystem 14 owns commands. Subsystem 08 owns the
eventual generated theme values and fonts. The engine owns IRC semantics and never reads DOM
selection.

## Testing

Component tests cover `Selectable`, `Line`, context resolution, and handler cleanup. Pure unit
tests cover messages, actions, dividers, mentions, empty input, and newline flattening in the
multi-row serializer, and the copy handler's endpoint trimming and one-row text. The debug message list wires real row data into the copy handler. Playwright covers
computed styles, pointer selection/copy, context menus, CLS, idle, hidden catch-up, and the built
app. `message-copy.spec.ts` drives copying in Chromium and WebKit desktop: a partial selection
in one message, a double-clicked word, a selection across two messages with their time and nick painted, a WebKit triple-click, a
drag that starts on a link, and Copy text on own, peer and multi-line messages. Every later
user-visible UI task keeps this audit green.

## Later

- Render command-backed browser menus and Tauri native menus from registered providers.
- Add final message action/divider projections with the message-list milestone.
- Add bundled metric-adjusted font faces and preload hints with task 4.
- Extend the waste harness to the planned 60-second idle and long-session soak gates.
- Verify long-press, rubber-band behavior, Dynamic Type, and native menus on real iOS/Android and
  Tauri devices; Playwright cannot faithfully emulate them.

## Questions for Luiz

1. When final message kinds land, should notices use `-nick- text` or the ordinary `<nick>` form?

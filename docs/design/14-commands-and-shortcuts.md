# 14 — Commands and shortcuts

Status: proposed for milestone 1 review.

## Problem

Every app action needs one typed identity and one availability rule. Keyboard shortcuts, the
switcher, help, buttons, tooltips, Tauri menus, slash commands, and later context menus are views
of the `ActionRegistry`; none may invent an action ID, label, or binding. Defaults must work in both a
browser and Tauri without corrupting text entry or assuming a US keyboard. Their primary audience
is people arriving from Slack or Discord; familiarity with terminal IRC clients or Vim is not
assumed.

This subsystem routes UI intent. `EngineRequest` remains the Rust-owned UI-to-engine protocol in
subsystem 02, slash `Command`s and their runtime `CommandSpec`s come from the engine, and
capability evidence remains the action projections in subsystem 17.

## Registry types

```ts
export type Platform = "macos" | "linux" | "windows" | "ios" | "android";
export type Shell = "web" | "tauri";
export type BrowserFamily = "chromium" | "firefox" | "webkit";
export type ActionScope =
  | "global" | "desktop" | "mobile" | "sidebar" | "messageList"
  | "messageNavigation" | "composer" | "switcher" | "list" | "settings"
  | "paneLayout" | "paneMode" | "separator" | "onboarding" | "help";

export interface ActionSpec<I extends ActionId> {
  readonly id: I;
  readonly title: MessageKey;
  readonly group: CommandGroup;
  readonly scope: ActionScope;
  readonly command?: CommandSpec;
  readonly menu?: MenuPlacement;
  readonly availability: (context: ActionContext) => ActionAvailability<I>;
  readonly handler: (action: AvailableAction<I>, services: ActionServices) => Promise<void>;
}

export type ActionAvailability<I extends ActionId> =
  | { readonly state: "available"; readonly args: ActionArgs[I] }
  | { readonly state: "unavailable"; readonly reason: UnavailableReason };

export type AvailableAction<I extends ActionId> = {
  readonly id: I;
  readonly args: ActionArgs[I];
};
```

`ActionId` and `ActionArgs` are checked exhaustively. UI-only actions declare `ActionSpec`s in
TypeScript. Engine `CommandSpec`s arrive through the generated protocol and are adapted into the
same registry according to their declared surfaces; the runtime collection is not a closed union,
so later user-defined commands can join it. Views call
`t(spec.title)`; the registry stores no English display string. Availability returns the typed
arguments needed by the handler, so a handler cannot run without a resolved current action.
Capability-gated commands resolve from `NetworkActions`, `BufferActions`, or `MessageActions` in
17. Pane commands resolve from the focused leaf plus `paneInDirection` or `nearestDivider` in 09.
The handler dispatches either a UI reducer action or an `EngineRequest` from 02 and revalidates at
that boundary. Unavailable commands are absent from shortcuts, switcher, menus, and controls; a
command that becomes unavailable while a menu is open closes safely without dispatch.

```ts
export type Modifier = "Control" | "Alt" | "Shift" | "Meta" | "Mod";
export type KeyMatch =
  | { readonly kind: "key"; readonly value: string }
  | { readonly kind: "code"; readonly value: KeyboardEventCode };

export interface KeyChord {
  readonly modifiers: readonly Modifier[];
  readonly match: KeyMatch;
  readonly input: "never" | "nonText" | "emptyComposer" | "always";
  readonly repeat: "allow" | "deny";
}

export interface KeyBinding {
  readonly action: ActionId;
  readonly sequence: readonly [KeyChord, KeyChord?];
  readonly platforms: readonly Platform[];
  readonly shells: readonly Shell[];
  readonly browsers?: readonly BrowserFamily[];
  readonly scopes: readonly ActionScope[];
  readonly when?: BindingCondition;
}
```

`Mod` resolves to Command on Apple platforms and Control elsewhere. A sequence has at most two
steps and times out after 1,000ms; `Escape`, focus change, composition start, or an unmatched key
cancels it without consuming the unmatched key. `browsers` is allowed only for web bindings and
distinguishes a known host interception, not product behavior. Conditions are a closed data union
such as `desktop`, `multiplePanes`, `emptyComposer`, `selectedMessage`, and `focusedSeparator`,
never an arbitrary callback.

## Scope and resolution

The active stack, outermost first, is `global → shell → region → focused widget → mode → overlay`.
Each open overlay adds its own region/widget/mode scopes; the top overlay is innermost. The event's
composed path identifies the focused widget, rather than a duplicated global focus flag.

Resolution processes the stack inward-to-outward, then user bindings before defaults, then the
longest matching sequence. A chord may resolve to only one available command at a given scope and
platform/shell. Equal candidates are a registry error, not an order-dependent winner. A match
calls `preventDefault()` and `stopPropagation()` before dispatch. Unavailable bindings are skipped
so an outer valid binding may win.

`navigation.escape` is the sole Escape cascade: dismiss the top overlay, cancel message/placement
mode, mark the focused buffer read when the message list owns focus, then focus the composer. A
second Escape in the composer does nothing. Overlay close restores its invoker; roving-tabindex
lists retain their active item; keyboard focus always has a tokenized `:focus-visible` ring.

## Matching and typing safety

- Listen to `keydown`. Reject `isComposing`, legacy `keyCode === 229`, `key === "Dead"`, and
  `key === "Process"`. Completion and send let the composer's composition handlers finish first.
- `event.key` is the default. Printable letters are Unicode-case-folded; punctuation uses the
  produced character, so AZERTY and Dvorak users press the character shown, not a US position.
- `event.code` is used only by bindings marked `code`: native buffer slots and every
  macOS Option-plus-printable default (letter, digit, or punctuation), because Option can turn the
  intended key into `å`, `¡`, or another character. Arrows and named keys still use `event.key`.
- Never treat `Ctrl+Alt` as a shortcut when `getModifierState("AltGraph")` is true. This preserves
  characters entered with AltGr on Windows and Linux.
- `input: "never"` excludes `input`, `textarea`, `select`, contenteditable, ARIA textbox, and the
  composer. `nonText` admits modified app commands but excludes plain keys and OS/readline editing
  chords. `emptyComposer` additionally requires no text, selection, completion, or composition.
- Contextual arrows, Enter, Delete, and Escape run only in the widget or mode that owns them.
  macOS readline chords (`Ctrl+A/E/K/N/P`) and word movement (`Alt+Left/Right`) are never captured
  in text. `Ctrl+N/P` is an extra only inside the switcher/list widget.
- Repeats are allowed only for list/message motion, page scrolling, and pane resizing. Destructive,
  overlay, split, send, and navigation commands deny repeats.
- A printable key in the message list focuses the composer and then inserts through normal input;
  it is not prevented or replayed synthetically.

## Default keymap

Slack's current desktop/web list and Discord's current shortcut and keyboard-navigation guides are
the research sources. “Both” means their binding agrees; “ours” means neither product has a safe
equivalent. The macOS and Linux/Windows columns are Tauri defaults. “Same” in Web means the
platform chord; pane-mode entries mean prefix, then key. Controls, switcher rows, and message
action menus remain additional discovery routes, never the only route for a frequent action.

Research references: [Slack keyboard shortcuts](https://slack.com/help/articles/201374536-slack-keyboard-shortcuts),
[Slack keyboard navigation](https://slack.com/help/articles/115003340723-Navigate-Slack-with-your-keyboard),
[Discord shortcut guide](https://support.discord.com/hc/en-us/articles/31232432266647-Discord-Commands-Shortcuts-and-Navigation-Guide),
[Discord Quick Switcher](https://support.discord.com/hc/en-us/articles/115000070311-Quick-Switcher),
and [Discord keyboard navigation](https://discord.com/blog/how-to-navigate-discord-using-only-your-keyboard).

| Action ID — action | macOS | Linux / Windows | Web | Source |
|---|---|---|---|---|
| `switcher.open` — Jump to / browse channels and DMs | `⌘K` | `Ctrl+K` | same | both |
| `palette.open` — run an available action | `⇧⌘P` | `Ctrl+Shift+P` | `Mod+Shift+.` | VS Code / ours web fallback |
| `shortcuts.open` — shortcut help | `⌘/` | `Ctrl+/` | same | both |
| `settings.open` — settings | `⌘,` | `Ctrl+,` | `Mod+Shift+,` | both / ours web fallback |
| `navigation.escape` — close/cancel/focus composer | `Esc` | `Esc` | scope cascade above | both |
| `navigation.back` / `navigation.forward` | `⌘[` / `⌘]` | `Alt+Left` / `Alt+Right` | `Mod+Alt+[` / `Mod+Alt+]` | Slack / ours web fallback |
| `search.open` — search current surface | `⌘F` | `Ctrl+F` | same; intentionally replaces find-in-page | both |
| `buffer.open` — join channel/start DM (design 42) | `⇧⌘K`; Mac app also `⌘T` | `Ctrl+Shift+K` | macOS: `⇧⌘K`; Linux/Windows: `Ctrl+Alt+K` | Slack / ours web fallback |
| `buffer.previous` / `buffer.next` | `⌥Up` / `⌥Down`, never in text; also `⌃⇧Tab` / `⌃Tab` and `⇧⌘[` / `⇧⌘]`, even from the composer | `Alt+Up` / `Alt+Down`, never in text; also `Ctrl+Shift+Tab` / `Ctrl+Tab` | `⌥Up` / `⌥Down` (`Alt+Up` / `Alt+Down`) only; never in text | both / browser tabs |
| `buffer.previous-unread` / `buffer.next-unread` | `⌥⇧Up` / `⌥⇧Down` | `Alt+Shift+Up` / `Alt+Shift+Down` | same; never in text | both |
| `buffer.jump-important` | `⌥A` | `Alt+A` | same; physical `KeyA`, never in text | irssi / ours |
| `buffer.jump-1` … `buffer.jump-9` | `⌘1` … `⌘9` | `Ctrl+1` … `Ctrl+9` | macOS/Windows: `Alt+1…9`; Linux: `Ctrl+Alt+1…9` | ours |
| `buffer.mark-read` | `Esc` in message list | `Esc` in message list | same, via `navigation.escape` | both |
| `buffer.mark-all-read` | `⇧Esc` | `Shift+Esc` | `Mod+Alt+A` | Slack / ours web fallback |
| `buffer.load-older` | `⌥PgUp` | `Alt+PgUp` | same, including from the composer | ours |
| `pane.mode` — enter pane mode | `⌥⌘P` | `Ctrl+Alt+P` | same | ours |
| `pane.focus` / `pane.show-buffer` | focus pane / `Return` on selected buffer | focus pane / `Enter` | same | ours |
| `pane.open-buffer-right` | `⌘Return` | `Ctrl+Enter` | selected sidebar/switcher row; same | Slack |
| `pane.split-right` / `pane.split-down` | `⌘\` / `⇧⌘\` | `Ctrl+\` / `Ctrl+Shift+\` | pane mode `\` / `-` | ours |
| `pane.focus-left/right/up/down` | `⌃⌘Left/Right/Up/Down` (works in the composer) | `Ctrl+Shift+Left/Right/Up/Down` outside text inputs only; in text, pane mode arrows | pane mode arrows | ours |
| `pane.move-left/right/up/down` | `⌥⇧⌘A/D/W/S` | `Ctrl+Alt+Shift+A/D/W/S` | pane mode `Shift+arrows` | ours |
| `pane.grow` / `pane.shrink` | `⌥⌘P`, then `]` / `[` | `Ctrl+Alt+P`, then `]` / `[` | pane mode `]` / `[`; focused separators also use arrows | ours |
| `pane.toggle-zoom` | `⇧⌘Return`; pane mode `Z` | `Ctrl+Shift+Enter`; pane mode `Z` | same | ours |
| `buffer.close` — close the current conversation | `⌘W` (Mac app menu) | `Ctrl+W` | none; the browser owns it | browser tabs |
| `pane.close` | pane mode `W`/`X`; `⌘W` once split panes land | pane mode `W`/`X`; `Ctrl+W` once split panes land | pane mode `W`/`X` | ours |
| `sidebar.toggle` | `⇧⌘D` | `Ctrl+Shift+D` | `Mod+Alt+S` | Slack / ours web fallback |
| `members.toggle` | `⌘.` | `Ctrl+.` | same | Slack right sidebar |
| `message.page-up` / `message.page-down` | `PgUp` / `PgDn` | `PgUp` / `PgDn` | same, including empty composer | both |
| `message.jump-new` / `message.jump-bottom` | `⇧PgUp` / `End` | `Shift+PgUp` / `End` | message-list scope; same | Discord / Slack |
| `message.select-last` | `Up` in empty composer | `Up` in empty composer | selects latest own message; see below | both expectation, ours behavior |
| `message.previous` / `message.next` | `Up` / `Down` | `Up` / `Down` | message-navigation mode | both |
| `message.actions.open` | `Return` or Menu | `Enter` or Menu | selected-message scope | Slack/Discord route |
| `message.reply` / `message.react` | `R` / `E` | `R` / `E` | selected-message scope; capability-gated | ours, Discord-style navigation |
| `message.copy` | `⌘C` | `Ctrl+C` | selected message; DOM selection wins first | Discord |
| `message.redact` | `Delete` | `Delete` | selected own message; confirmation required | Slack |
| `message.retry` | `Return` | `Enter` | focused failed-message control | ours |
| `composer.send` / `composer.newline` | `Return` / `⇧Return` | `Enter` / `Shift+Enter` | composer only | both |
| `composer.complete-next` / `composer.complete-previous` | `Tab` / `⇧Tab` | `Tab` / `Shift+Tab` | completion open; otherwise focus moves | both convention |
| `composer.history-previous` / `composer.history-next` | `⌘Up` / `⌘Down` | `Ctrl+Up` / `Ctrl+Down` | nonempty composer only | Discord |
| `composer.upload` — attach file (later) | `Enter` on Attach control | same | same | Slack/Discord route |
| `list.previous`, `list.next`, `list.open`, `list.open-beside` | arrows, `Return` / `⌘Return` | arrows, `Enter` / `Ctrl+Enter` | focused list scope | Slack/Discord route / Slack |
| `separator.decrease` / `separator.increase` | arrow; `⇧` = 10× | arrow; `Shift` = 10× | focused separator | ARIA / ours |
| `mobile.tab-chats`, `mobile.tab-activity`, `mobile.tab-settings` | `⌘1/2/3` | `Ctrl+1/2/3` | Tauri mobile hardware keyboard only | ours |
| `network.connect`, `network.disconnect`, `network.open-server`, `network.add`, `network.remove`, `channel.part` | `Return` | `Enter` | focused control or switcher | ours |
| `network.import-bouncer` / `push.configure` | `Return` | `Enter` | focused control/switcher when projected by 17 | ours |
| `activity.mark-all-read` | `⇧Esc` | `Shift+Esc` | `Mod+Alt+A` in Activity scope | Slack / ours web fallback |

Slack defaults Up in an empty composer to edit the last sent message, and Discord documents edit
last message there as well. IRC has no interoperable edit operation. Weblounge therefore makes
`message.select-last` select the newest visible message authored by the current account and enter
message navigation; the user can reply, copy, or redact it when those actions exist. It does not
copy the old body into the composer, because sending that text would create a duplicate message
that only resembles an edit. If no own message is visible, Up has no effect.

The research cross-check also found Slack's desktop-only `Mod+O` and Discord's `Mod+Shift+U` for
upload. Both conflict with browser/OS behavior, and uploads are later work, so `composer.upload`
uses the accessible Attach control until that subsystem chooses a safe capability-gated binding.
Slack uses `Mod+Shift+K` to browse DMs on macOS and Discord folds DMs into `Mod+K`; Weblounge keeps
the Slack-shaped chord on macOS. Web on Linux/Windows uses `Ctrl+Alt+K` because Firefox owns
`Ctrl+Shift+K`; Firefox macOS instead owns `⌥⌘K`, so the Slack chord remains safe there.

Engine command entries use stable command-derived action IDs and retain their runtime
`CommandSpec`; UI-only actions use the IDs below. They are shown in the palette when their surface
metadata includes it but do not receive global chords.
Controls without a bespoke global chord remain reachable by Tab plus Enter/Space and appear in the
switcher when their action exists. Frequent actions in the table also have a chord in every shell.

### Conversation slots and number hints

`buffer.jump-N` opens the Nth conversation row of the desktop sidebar, counted top to bottom
across networks in the order the sidebar draws them. Network header rows (server buffers) never
take a number, and neither does anything the sidebar does not draw: closed DMs and unavailable
buffers. The sidebar has no collapsible sections today; if sections become collapsible, hidden rows
are skipped too. Numbers always match what the user can see and shift when a row closes or joins.
A slot with no row is not captured, so the keystroke reaches the page.

The native keymap (`⌘1…9` on macOS, `Ctrl+1…9` elsewhere) applies in Tauri and in the Mac app,
which identifies itself by injecting `globalThis.__WEBLOUNGE_SHELL__ = { kind: "macos-app", … }`
before any page script. `platform/host-shell.ts` is the only reader. The marker only picks a
presentation, because any page script could set it, so it must never gate a security decision.
Without it the app uses the web keymap, and the browser target never binds `Mod+digits`.

While the user holds exactly the jump chord (`⌘`, `Ctrl`, `⌥`/`Alt` or `Ctrl+Alt`, as in the
table), each of the first nine rows shows its number after `--wl-time-hint-hold` (400ms), so quick
chords such as `⌘C` never flash numbers. The hint fades in with `--wl-motion-fade`, which reduced
motion zeroes; the hold delay is a time token, not motion, so it stays. Jump digits keep the hold:
pressing `⌘2` and then `⌘5` leaves the numbers showing (and updated) until the modifier is
released, whether or not a row holds that number, and a jump during the hold delay neither
restarts nor skips it. Releasing a modifier, pressing any other key or modifier (so `⌘C` or `⌘K`
leave nothing behind), window blur, or the page becoming hidden hides the hints at once. Modifier
auto-repeat never brings them back, and `AltGraph` never shows them.

Each sidebar row has one fixed-width trailing slot that shows at most one item, in this order:

1. the number hint, while the jump chord is held (rows 1–9);
2. the close button, while a closable row (a DM) is hovered or has focus;
3. the unread or mention badge;
4. nothing.

Rows past the ninth keep their badge or close button while the chord is held. The slot width
never changes, so the name's ellipsis stays put. Hidden items keep their DOM and the row's
accessible name still says "N unread"; hints are `aria-hidden`.

## Command palette

The command palette is a mode of the quick-switcher omnibar, retaining its dialog, combobox,
listbox, focus trap and invoker restoration. Tauri opens it with `Mod+Shift+P`; web uses
`Mod+Shift+.` because Firefox owns the native chord. Typing `>` as the first switcher character
enters command mode in every shell, and deleting it returns to buffer mode. Rows come only from
available registry entries whose surface metadata includes `palette`, show the resolved chord and
optional group, and rank fuzzy matches with recently run actions. Running an action closes the
overlay. Runtime engine commands with required arguments stay absent until the registry can prompt
for their typed arguments.

Typing `+` first enters the open-a-conversation mode in the same way: channels you haven't joined
and people to message, with the server lookups budgeted in design 42. `buffer.open` opens the
omnibar with `+` typed, and buffer mode falls through to those rows when nothing open matches.

### Omnibar rows

Switcher and palette rows share one grid (option C of the omnibar column audit, agreed by Luiz
2026-11-16): an 18px leading column, the name with an optional muted suffix (`1fr`), and one
fixed-width trailing slot holding at most one item. Nothing sits between the name and the slot,
so no column can go ragged.

| Row | Leading | Suffix | Slot |
|---|---|---|---|
| Channel, DM, bot | the sidebar's prefix: `#` (or the channel's own sign), presence dot, bot icon | network label, only when more than one network is configured | unread or mention badge |
| Palette action | `>` | group, hidden for the default “Commands” group | the first active binding, as keycaps |
| Open mode (design 42) | `#`, presence dot, bot icon | a listed channel's topic | a listed channel's user count |

- The leading column renders with the sidebar row's prefix component, so a DM reads the same in
  both places; a DM with no known presence has an empty leading cell. Names with unread messages
  are bold, as in the sidebar.
- The suffix sits right after the name and gives way first: it shrinks to its ellipsis before the
  name starts to truncate. The network count includes disconnected networks, so the suffix never
  flickers while one reconnects.
- The slot shows one binding only. All of an action's bindings stay in help, the row's tooltip
  and the option's `aria-keyshortcuts` (space-separated, WAI-ARIA tokens).
- A chord shows each key as its own keycap (feedback F42, direction A, agreed by Luiz
  2026-11-17): 12px UI font, caps 20px tall with a 2px bottom edge, 3px apart. Each cap is filled
  with 7% and outlined with 24% of the row's text colour, so caps stay visible on the selected row
  in every theme. A macOS label splits into one cap per modifier glyph plus the key (`⇧` `⌘` `,`);
  other platforms split on `+` (`Ctrl` `Shift` `,`). The modifier glyphs `⌘⌥⇧⌃` use
  `--wl-font-key-symbols` (the system UI font): Inter and the theme fonts lack them, and their
  fallbacks drew them far smaller than the letters. The caps are hidden from assistive tech; the
  label as written is read instead.
- The slot has a fixed width (`--wl-omnibar-slot-width`, 116px) sized for the longest primary
  label, `Ctrl+Shift+,` on Linux (about 115px as keycaps). A subgrid on the listbox would size
  the slot to the widest cell of the current results, so the name's ellipsis would move as the
  user types; a fixed width keeps every edge still. The palette e2e tests, with macOS and Linux chords, fail if a label ever outgrows
  the slot.
- Matched characters are not highlighted yet (PLAN F38).

## Pane mode

`pane.mode` is `Mod+Alt+P` in every desktop shell and has `input: "always"`, so it works while a
composer is focused. It does not run during IME composition. It pushes the `paneMode` scope without
moving DOM focus and shows a small nonmodal tokenized overlay beside the focused pane:

| Key in pane mode | Action |
|---|---|
| arrows | focus the spatial pane |
| `Shift+arrows` | move the focused pane |
| `\` / `-` | split right / down |
| `W` or `X` | close pane |
| `Z` | maximize or restore pane |
| `[` / `]` | shrink / grow at the nearest divider |
| `1` … `9` | focus pane by stable visual order; unavailable numbers do nothing |
| `Esc` | exit without an action |

The mode is one-shot for focus, move, split, close and zoom: a successful action exits it. Resize
(`[` / `]`) is repeatable, like tmux's repeat keys: it keeps the mode active and restarts the
timeout, so a pane can be resized step by step. The mode also exits after 1,500ms without a key, on blur, when
focus leaves the desktop workspace, on composition start, or on an unmatched key. Escape and
matched keys are consumed; an unmatched key exits without being consumed, so a printable key still
reaches the composer. The overlay and a polite live region announce “Pane mode” plus the key groups;
exit announces the performed action or “Pane mode cancelled.” Reduced motion removes its fade.

The web build uses pane mode where direct chords would be swallowed or collide across browsers.
Tauri exposes the same mode for consistency while retaining direct split, focus, zoom, and close
chords. No safe cross-desktop direct resize chord survived macOS accessibility zoom and GNOME
workspace checks, so pane mode is the resize binding in every shell; focused separators remain an
additional ARIA route.

## Conflict analysis

The checked references are Apple HIG/Safari/VoiceOver, Chrome and Firefox shortcut lists, Windows
accessibility shortcuts, GNOME/KDE defaults, and the NVDA guide. Browser/desktop customizations can
still change them, so the compatibility matrix is an executable fixture, not a permanent claim.

| Defaults | Known conflict and disposition |
|---|---|
| `Mod+K`, `Mod+/`, `Mod+F` | Browsers assign omnibox/quick-find/find behavior, but Slack and Discord web establish the first two; search intentionally replaces find. **Verify (manual/Playwright):** Chrome, Firefox, Safari delivery. |
| native `Mod+Shift+P`; web `Mod+Shift+.` | Firefox owns the native chord for private browsing. No published major browser, desktop or screen-reader default was found for the punctuation fallback; it follows produced-character matching. **Verify (manual/Playwright):** non-US punctuation layouts and assistive technology. |
| native `Mod+,`; web `Mod+Shift+,` | Browsers may own the conventional preferences chord. No major browser, macOS, Windows, GNOME/KDE, VoiceOver, or NVDA default was found for the shifted web chord. **Verify (manual/Playwright)** its punctuation matching on non-US layouts. |
| native `Mod+[`/`]`, `Alt+Left/Right`; web `Mod+Alt+[`/`]` | Safari and other browsers own the native history chords, and Chrome macOS owns `⌥⌘Left/Right` for tabs. Brackets avoid both published sets. `Ctrl+Alt` may be AltGr, so the AltGraph guard wins. **Verify (manual/Playwright):** browser delivery and GNOME/KDE custom defaults. |
| native `Mod+Shift+K`; web macOS `Mod+Shift+K`; web Linux/Windows `Ctrl+Alt+K` | Firefox owns `Ctrl+Shift+K` on Linux/Windows and `⌥⌘K` on macOS for Web Console. The platform split avoids both; `Ctrl+Alt` remains subject to the AltGraph guard. **Verify (manual/Playwright):** Safari and Linux AltGr layouts. |
| `Alt+Up/Down`, `Alt+Shift+Up/Down`, `Alt+A` | These overlap macOS text movement, Windows/NVDA reading, menu mnemonics, and Option-produced characters. They use `event.code` where required and never run in text. **Verify (manual/Playwright):** NVDA focus mode and installed webviews. |
| native `Ctrl+Tab`/`Ctrl+Shift+Tab`; native macOS `⇧⌘]`/`⇧⌘[` | Every browser owns these to switch tabs, and desktop browsers do not deliver `Ctrl+Tab` to the page, so the web keeps `Alt+Up/Down` only. In the Mac app and Tauri the page owns the window, so `buffer.next`/`buffer.previous` take the Safari/Chrome tab chords, step through the sidebar rows in drawn order and wrap at the ends. They match the literal Control key (never `⌘Tab`, which macOS owns) and the physical bracket keys (`code`), because Shift changes the produced character. The composer's Tab completion ignores Control/Command+Tab. **Verify (manual):** WKWebView delivery of `⌃Tab` with VoiceOver on. |
| native `Mod+1…9`; web `Alt+1…9` | Chrome, Firefox, and Safari own `Mod+digits`. On Linux both Firefox and Chrome own `Alt+digits`, so Linux gets `Ctrl+Alt+digits`; AltGraph is never captured. Windows menu access and macOS Option characters were checked. **Verify (manual/Playwright):** all digit rows on each browser/OS. |
| native `Shift+Esc`; web `Mod+Alt+A` | Chrome/Firefox may own Shift+Escape for Task Manager, so it is Tauri-only. The web chord avoids Chrome's `Ctrl+Shift+A` tab search and keeps `Alt+A` available for important unread. **Verify (manual/Playwright):** VoiceOver and Linux AltGr behavior. |
| `Alt+PgUp` | Browsers use `Ctrl+PgUp/PgDn` for tabs; no major OS/browser default was found for Alt+PageUp. Screen readers may interpret paging in browse mode. **Verify (manual/Playwright):** NVDA and VoiceOver from the composer. |
| `Mod+Alt+P` pane prefix | Avoids browser print (`Mod+P`), Firefox private browsing (`Ctrl+Shift+P`), macOS workspace/tab keys, GNOME workspace arrows, and VoiceOver's Control+Option modifier. Firefox uses it only inside its PDF viewer for presentation mode, not on an app page. `Ctrl+Alt` remains subject to the AltGraph guard. **Verify (manual/Playwright):** KDE/GNOME custom global shortcuts and Safari. |
| native `Mod+\`, `Mod+Shift+\`; pane-mode `\`/`-` | Safari uses Shift+Command+backslash for tab overview, so native split chords are Tauri-only. Plain symbols are captured only after the explicit prefix and match produced characters. **Verify (manual/Playwright):** ISO/AZERTY layouts. |
| native pane focus `⌃⌘arrows` (macOS), `Ctrl+Shift+arrows` (Linux/Windows) | `⌃⌘arrows` has no default text-editing binding, so it works from the composer; **verify (manual):** Mission Control/Spaces customisations and third-party window managers (Rectangle, Magnet) that commonly claim `⌃⌘`/`⌃⌥⌘` arrows. `Ctrl+Shift+arrows` selects text on Linux/Windows, so it never runs in text; pane mode covers that case. Unlike `Mod+Alt+arrows`, they avoid Chrome macOS tab switching, GNOME/Ubuntu workspaces, Intel display rotation, Windows Magnifier, and VoiceOver. **Verify (manual):** KDE custom bindings. |
| native pane move `Mod+Alt+Shift+A/D/W/S` | Letter directions avoid GNOME's shifted workspace arrows and graphics-driver rotation arrows. macOS Dock/Hide commands without Shift were checked; AltGraph is never captured. **Verify (manual):** localized desktop-environment shortcuts. |
| pane-mode arrows, shifted arrows, letters, digits, brackets | These conflict with editing and screen-reader browse keys only inside the explicitly entered, visible mode; unmatched input passes through. **Verify (manual/Playwright):** VoiceOver Quick Nav and NVDA browse/focus modes. |
| `Mod+Shift+Enter` | No major browser, desktop, or screen-reader reservation was found. **Verify (manual/Playwright):** Safari, VoiceOver, GNOME, and KDE. |
| native `Mod+W`; pane-mode `W`/`X` | `Mod+W` closes browser tabs/windows and is Tauri-only; see “Closing the current conversation”. Web captures the letters only after the pane prefix; repeat is denied. |
| native `Mod+Shift+D`; web `Mod+Alt+S` | Slack establishes the native sidebar chord, but browsers use it for bookmark-all-tabs. No major default was found for the web replacement; `Ctrl+Alt` respects AltGraph. **Verify (manual/Playwright):** Safari and desktop environments. |
| `Mod+.` | Slack establishes this for the right sidebar and no major browser reservation was found. Command-period is also conventional Cancel on macOS. **Verify (manual/Playwright):** Safari/webviews. |
| `PgUp/PgDn`, `Shift+PgUp`, `End`, scoped arrows/Tab/Enter/Escape/Delete | Browser scrolling, editing, and screen-reader browse modes use these. They run only in the owning widget/mode; real controls retain native semantics. **Verify (manual/Playwright):** NVDA browse/focus behavior. |
| message-mode `R`/`E`, pane-mode `W`/`X`/`Z` | Plain letters never run from ordinary focus; the user must explicitly enter the visible owning mode. IME/dead-key guards apply and unmatched keys are not consumed. |
| composer `Mod+Up/Down`; list `Ctrl+P/N`; `Mod+C` | These overlap document/readline movement, print/new-window, and copy. They are limited to their owning widgets; DOM selection and native copy win before selected-message copy. |

Web defaults do not use `Mod+T/N/Q`, `Ctrl+Tab`, `Ctrl+Shift+T/N`, `Alt+F4`, system Meta/Super
shortcuts, `Mod+Alt+arrows`, or `Ctrl+Alt+Shift+arrows`. `Ctrl+Tab`, `Ctrl+Shift+Tab` and macOS
`⇧⌘[`/`]` are native-only: browsers keep them for tab switching and do not reliably deliver them,
while the Mac app and Tauri receive them. User overrides may request host-safe bindings in Tauri
but validation rejects reserved chords for web.

## Help and binding presentation

`shortcuts.open` opens a modal generated from available registry entries. It groups Global,
Navigation, Panes, Messages, Composer, Lists, and Settings; search matches localized title,
action ID, and rendered chord. Results update while typing, use a roving list, and close through
`navigation.escape`, restoring the invoker. `Mod+/`, a “Keyboard shortcuts” switcher row, and
the Settings link all dispatch the same action.

The formatter uses the current platform and active shell. macOS modifier glyphs always render in
Apple HIG order `⌃⌥⇧⌘` (correcting the addendum's `⌘⌥⇧⌃` example), omits `+`, and localizes key
names. Other platforms render `Ctrl+Alt+Shift+K`. `aria-keyshortcuts` uses WAI-ARIA tokens such as
`Control+K`, never glyphs. Optional-preset sequences are described in the accessible name because
ARIA has no sequence syntax.

Action rows in the switcher, button tooltips, help, and menus ask the same resolver for the first
active binding. No component contains shortcut prose. Tooltips append the visual label; controls
set `aria-keyshortcuts` only for a single chord that is active in that context; palette options
list every active binding of their action.

### Closing the current conversation

Decided by Luiz (2026-12-01). In the Mac app `⌘W` closes the conversation in view, the way it
closes a browser tab. Browsers own the chord, so the web has no binding; the sidebar's close
button, its menu and `/close` remain the web's routes.

| In view | `⌘W` |
|---|---|
| A DM | Closes at once and offers the 6 s Undo, as the sidebar close does. |
| A joined channel | Asks with the sidebar's Leave confirm; Cancel returns focus where it was. |
| A server row, or nothing | Hides the window, as the red button does. |
| Settings, the switcher or the palette | Closes that overlay, like `Esc`; the conversation stays. |

After a close the conversation on the row below opens (the row above when it was last) and focus
goes to its composer. The native menu's Close Conversation item carries the accelerator and sends
`buffer.close` through design 29's `weblounge:action`; the page hides the window itself, through
the window plugin's `hide`, when nothing is closable. Close Window moves to `⇧⌘W`, as in Safari, and
`⌘H` still hides the app.

Messages, Slack, Discord and Telegram use `⌘W` to close the window, so that habit closes a DM; the
Undo and the channel confirm are the guard. When split panes land (PLAN F14), `pane.close` takes
`⌘W` back while more than one pane is open.

## Tauri menus and mobile hardware keyboards

The Tauri adapter filters available registry actions for platform `macos|linux|windows`, shell
`tauri`, and menu metadata, then emits localized menu items and native accelerators from the same
single-chord bindings. Sequences and contextual plain keys are not menu accelerators. A menu event
dispatches its action ID back through availability resolution; capability/layout updates rebuild
or disable affected menu items in one batch. macOS uses standard Application/Edit/View/Window/Help
placement; Close Conversation owns `Mod+W` until split panes land, Settings owns `Command+,`, and
ordinary copy/paste stay native.

iPad and Android hardware keyboards first receive DOM bindings in the Tauri webview, with `Mod`
mapped to Command on iPadOS and Control on Android. UIKit `UIKeyCommand` can mirror stable global
single chords and their localized discoverability titles into the Command-hold HUD, but Tauri 2
needs a small native plugin and responder-chain validation; sequences and capability-dynamic
commands are unlikely HUD candidates. Android has no equivalent system HUD, so the in-app help is
authoritative. This is feasibility only; packaging design 19 decides the native bridge.

## User overrides

```ts
export interface KeymapOverridesV1 {
  readonly version: 1;
  readonly actions: Readonly<Partial<Record<ActionId, OverrideEntry>>>;
}
export type OverrideEntry =
  | { readonly kind: "disabled" }
  | { readonly kind: "replace"; readonly bindings: readonly UserBinding[] }
  | { readonly kind: "add"; readonly bindings: readonly UserBinding[] };
```

This device-local data layer is decoded, normalized, and conflict-checked before use. Invalid or
future-version data is preserved but ignored with diagnostics. Overrides cannot add handlers,
titles, action IDs, availability rules, shell-reserved web chords, or `always` input policy.
There is no editing UI in this milestone.

## Testing

- Unit tests build every platform × shell × browser registry, reject equal-scope conflicts and
  reserved web chords, and require every frequent command to resolve to a direct chord in every
  applicable shell. A golden lists resolved/display/ARIA labels.
- Event fixtures cover macOS/Windows/Linux modifiers, AltGraph, repeat, dead keys, composition and
  `keyCode 229`, editable/contenteditable/ARIA textbox guards, empty composer, and Escape priority.
- AZERTY and Dvorak fixtures prove letter/symbol `event.key` matching; macOS Option-letter/digit
  and slot fixtures prove deliberate `event.code` matching without leaking to AltGr.
- Registry tests project each 17 action and each 09 layout query, then remove it and prove the
  shortcut, switcher row, menu, help row, tooltip, and ARIA value disappear together.
- Playwright drives only the keyboard to switch and join buffers, jump to unread, mark all read,
  load history, toggle panels, navigate back/forward, open settings/help/search, select/reply/react/
  copy a message, and split/focus/move/resize/zoom/close panes in Chromium, Firefox, and WebKit.
  Pane-mode coverage enters from a nonempty composer, checks the overlay and live announcement,
  exercises every key, and proves timeout, Escape, IME, and unmatched typing return safely.
- Manual release checks cover Safari native interception, Chrome/Firefox on three desktop OSes,
  GNOME/KDE custom defaults, Windows Magnifier, VoiceOver Quick Nav, NVDA browse/focus modes, and
  iPad/Android hardware keyboards. Unverified rows above remain test-plan items.

## Boundaries and out of scope

This subsystem owns action identity, localization keys, availability wiring, binding data,
resolution, display, help, override decoding, and menu generation. It does not own engine action
semantics, pane geometry, focus-widget implementation, slash parsing, context-menu contents,
settings persistence, or native mobile plugins.

Rebinding UI, command macros, multi-stroke sequences longer than two, context menus, global OS
hotkeys while the app is unfocused, and touch/gesture mappings are out of scope.

## Later

- Build the rebinding/conflict UI on the existing override data.
- Add context-menu projections and native mobile shortcut bridges with their subsystem designs.
- Revisit any default that manual assistive-technology testing proves unreliable.
- Offer an optional “terminal/Vim” preset containing the old `G then …` and `S then …` sequences
  plus single-letter message actions. They are never defaults or the only route to an action.

## Decisions

- Use typed availability to produce handler arguments rather than checking capabilities in views.
- Name this UI subsystem actions: `ActionRegistry`, `ActionId`, and `ActionSpec`. Reserve `Command`
  for slash commands and `EngineRequest` for UI-to-engine protocol messages.
- Merge UI-only TypeScript actions with runtime engine `CommandSpec`s in the action registry.
  Palette, shortcuts, help, and later context menus consume only that merged registry.
- Reuse the quick-switcher omnibar for a VS Code-style palette; `>` switches modes in every shell,
  while Tauri uses `Mod+Shift+P` and web uses `Mod+Shift+.`.
- Use `event.key` by default and explicit `event.code` only for slot and macOS Option-printable
  bindings.
- Render macOS modifiers in `⌃⌥⇧⌘` order.
- Keep overrides device-local data with no milestone-1 UI.
- Give every frequent action a direct binding in every applicable shell; controls and switcher rows
  are supplemental routes.
- Use `Mod+Alt+P` for a 1,500ms pane mode in web and Tauri (one-shot, except repeatable resize); use it as the cross-shell
  resize binding and as the web fallback for host-owned pane chords.
- Use `Alt+1…9` for web buffer slots on macOS/Windows and `Ctrl+Alt+1…9` on Linux.
- Use `⌃⌘arrows` (macOS) and `Ctrl+Shift+arrows` outside text (Linux/Windows; pane mode in text) for native pane focus,
  because `Mod+Shift+arrows` selects text in the composer; and shifted `W/A/S/D` chords for native pane moves,
  avoiding browser tab and desktop workspace arrow bindings.
- Luiz, 2026-10-27: optimize defaults for people coming from Slack and Discord; keep terminal/Vim
  sequences and single-letter message actions in an optional later preset only.
- Luiz, 2026-10-27: Up in an empty composer selects the latest visible own message for navigation;
  it does not simulate an IRC message edit.
- Luiz, 2026-11-13: number `buffer.jump-N` by visible sidebar conversation rows, show the
  numbers while the jump chord is held, give each row one trailing slot (hint, then close, then
  badge), and use the native keymap in the Mac app.
- Luiz, 2026-11-14: in native shells, add the browser tab chords (`⌃Tab`/`⌃⇧Tab`, and `⇧⌘]`/`⇧⌘[`
  on macOS) to `buffer.next`/`buffer.previous`; the web keeps `⌥Up`/`⌥Down`.

## Questions for Luiz

None. The remaining uncertainty is platform verification, not a product decision.

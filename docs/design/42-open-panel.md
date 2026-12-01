# 42 — Open a conversation

Status: decisions O1–O4 accepted by Luiz (2026-12-01). The working mockup,
`docs/reference/open-panel.html`, is the source of truth for behaviour and look. This extends
design 14 (the omnibar, its row grid and the `buffer.open` action).

## Problem

The ⌘K switcher only finds conversations that are already open. There is no way to find a channel
you haven't joined or to message someone you share no channel with, short of typing `/join` or
`/msg`. Finding them costs server commands, and production Ergo runs its default fakelag (a burst
of 5 commands, then 2 a second): a panel that asks the server on every keystroke would delay every
line the user sends.

## Decisions (Luiz, 2026-12-01)

| ID | Decision |
|---|---|
| O1 | It is a mode of the ⌘K omnibar, entered by typing `+` first, as `>` enters the command palette. `buffer.open` opens the omnibar with `+` typed; deleting the `+` returns to Jump to. |
| O2 | Enter on a channel joins it at once; `⌘↵` (`Ctrl+Enter`) opens the selection in the right pane (`pane.open-buffer-right`). |
| O3 | ⌘K without `+`, when nothing open matches, falls through to the same person and `#`-channel rows. |
| O4 | The phone gets the same list later (a compose button opening it as a sheet). Not in this round. |
| O5 | The empty query's people are your channels' online members without an open DM, not past DMs (v0.4.0 feedback; this overrides the mockup). |

Chords: `buffer.open` keeps design 14's row (`⇧⌘K`, `Ctrl+Shift+K`, and `Ctrl+Alt+K` on the
Linux/Windows web where Firefox owns `Ctrl+Shift+K`). The Mac app (`macos-app` host shell) also
binds `⌘T`; browsers own `Mod+T`, so the web never does (design 14 "Conflict analysis").

## Rows

Design 14's omnibar grid: leading prefix, name with a muted suffix, one trailing slot. No section
headers, no footer, no explanatory text. In order:

1. **People** (not when the query starts with a channel prefix): past DMs (sidebar order, then
   closed ones), then members of your channels, then people you watch (`MONITOR`). Leading: the
   presence dot, or the bot icon; empty slot. With an empty query, it suggests who is around
   instead: members of your channels the engine knows are online (not away, offline or unknown),
   bots included, except you and anyone whose DM is in the sidebar (⌘K reaches them). Whoever
   spoke most recently in a conversation the engine holds comes first, the rest by nick; only
   the first five. Once there is a query, open DMs match like anyone else and just open.
2. **Channels**. Not joined, from the server's list: `#`, name, the topic as suffix, the user
   count in the slot; biggest first when the query is empty. Joined: only when they match the
   query, with an empty slot; they just open.
3. **The typed nick**, as an ordinary person row, only once the server confirmed it exists. On
   weblounge.org that covers every member (always-on is mandatory), and offline members show away.
4. **A new channel**, only when the query starts with a channel prefix and no listed or joined
   channel has that name.

A query matches a person by nick and a channel by name or topic (substring, server casemapping).
Channels whose name starts with the query come first, then by user count. At most 50 rows.
Otherwise the panel shows "Nothing matches".

The ⌘K fallthrough (O3) asks for the same rows in `switcher` scope: people, and channels only for a
query that starts with a channel prefix. It never lists joined channels (the switcher shows them)
and never starts a `LIST`; it uses the list cached by the last panel.

## Server load budget

| Source | Command (papo) | Sent | Limits |
|---|---|---|---|
| Channel list | `LIST` (`client.list()`) | a panel search finds no fresh list | one in flight; reused 5 minutes, a failure too; a list past papo's 10,000 entries is unavailable until reconnect |
| Channel search (big networks) | `LIST *term*` (`client.list().channels([mask])`) | the term has 3+ characters and 400 ms passed with no newer keystroke | one in flight, the latest waits; cached per term for the session |
| Nick check | `WHO nick` (`client.who(nick)`) | the query is a valid nick of 2+ characters that matches no locally known person, and 400 ms passed with no newer keystroke | one in flight, the latest waits; cached per nick for the session, negatives and failures included |
| People you already know | none | | the engine's member, DM and presence state |

**Big network:** the server advertises `ELIST` with the `M` (mask) filter. The decision has to come
before any `LIST`, and ISUPPORT is all there is: papo doesn't expose the `RPL_LUSERCHANNELS` count
(papo gap), and `SAFELIST` says nothing about size (Ergo advertises it with `ELIST=U`). Ergo, and so
weblounge.org, gets the full list; Solanum (Libera), InspIRCd, UnrealIRCd and Hybrid search by
mask, and their empty query shows people only. A small network on those servers loses the browse
list; that is the price of never fetching Libera's tens of thousands of channels.

**Nick check command:** `WHO nick` over `WHOIS` and `MONITOR`. All three are one command, but `WHO`
answers in two lines with the away flag (`H`/`G`) and, with WHOX, the bot flag, and papo records
the answer in its state. Ergo answers it for a user who shares no channel, including an always-on
member with no session (away). `WHOIS` answers in about seven lines; `MONITOR` takes a list slot,
needs a second command to drop the watch, and carries no away state. The engine already uses
`WHO nick` for away checks (design 40).

Typing a 10-character unknown nick at human speed sends one `WHO`; opening the panel twice within
5 minutes sends one `LIST`. A panel session stays inside the burst of 5.

## Engine requests and events

```rust
EngineRequest::SearchOpen { network_id, query: String, scope: OpenScope } // query without the `+`
EngineRequest::JoinChannel { network_id, channel: String }
// DMs reuse EngineRequest::OpenDirect { network_id, nick, focus: true }.

EngineToUi::OpenResults { command_id, network_id, query, rows: Vec<OpenRow>, pending: bool }
EngineToUi::OpenSourcesChanged { network_id } // shared: every tab

enum OpenScope { Panel, Switcher }
enum OpenRow {
    Person { nick: String, presence: Option<PeerPresence>, bot: bool },
    Channel { name: String, topic: Option<String>, users: u32 }, // not joined
    Joined { name: String, topic: Option<String>, buffer_id: BufferId },
    NewChannel { name: String },
}
```

- `SearchOpen` answers at once, from what the engine knows, with `OpenResults` then
  `CommandResult`. It also starts whatever lookup the query needs, within the budget. `pending`
  is true while a lookup that could add rows for this query is waiting or in flight.
- When a lookup lands (or fails), the engine broadcasts `OpenSourcesChanged`; a tab with the panel
  open sends `SearchOpen` again with its current query, which the caches answer. A stale reply is
  cached under its own nick or term and never shown for another query. A lookup whose connection
  was replaced also broadcasts, so a waiting panel asks the new one.
- Each lookup kind waits on one key at a time: with the panel open in two tabs, the later search
  wins and the other tab stays pending until its next keystroke. papo's request timeout ends a
  lookup the server never answers, and a failure is cached like a negative for the session (a
  transient refusal hides that nick until reconnect). Each cache keeps at most 256 answers and
  starts over past that.
- `JoinChannel` is `/join` without the text: an already-joined channel only gets
  `FocusBufferRequested`; otherwise it joins through the same path and focuses when joined.
- Topics keep their formatting codes, like buffer topics; the `[+modes] ` prefix some servers put
  in front of a listed topic is dropped.
- Offline, `SearchOpen` answers from local state and starts nothing.

## Boundaries

The engine owns the sources, matching, ranking, the caches and the budget (`open_panel.rs`, and
`runtime/open_panel.rs` for the lookups). The UI owns the mode, the input, rendering, selection
and where an opened buffer goes. Nothing formats IRC: every command goes through papo.

## UI brief (next agent)

- **Mode.** `+` as the first character of the omnibar input enters open mode, like `>`. The
  `buffer.open` handler (a no-op stub in `DesktopShell.tsx`) opens the omnibar with `+` typed. Add
  `⌘T` to `buffer.open` for the Mac app only (design 14's `macos-app` keymap); never on the web.
- **Asking.** On every input change in open mode, send `search_open` with the text after `+`
  (scope `panel`) for the active buffer's network. Drop `open_results` whose `query` isn't the
  current text. On `open_sources_changed` for that network, send it again. `EngineClient` already
  decodes both events (`decodeOpenRow.ts`; types in `app/src/engine/generated`), and the worker
  already routes `open_sources_changed` to every tab.
- **Rows** (design 14 grid, the sidebar's prefix component). `person`: presence dot or bot icon,
  nick, empty slot. `channel`: `#`, name, topic suffix (rendered like the header topic), the
  `users` count in the slot. `joined`: `#`, name, topic suffix, empty slot. `new_channel`: `#`,
  name, nothing else. Rows arrive ranked; don't re-sort. Empty rows show "Nothing matches" only
  when `pending` is false; while pending, keep the previous rows.
- **Enter.** `person` → `open_direct` with `focus: true`; `channel` and `new_channel` →
  `join_channel`; `joined` → show its buffer. Close the omnibar. **`⌘↵`** does the same into the
  right pane: for `joined` use the buffer id; otherwise put the buffer named by the
  `focus_buffer_requested` that answers this request's id in the right pane instead of the
  focused one.
- **Fallthrough (O3).** In buffer mode, when no open buffer matches a nonempty query, send
  `search_open` with scope `switcher` and show its rows in place of the empty state.
- **Tests.** Playwright against the local Ergo: open with each chord, `+` from ⌘K, join an unjoined
  channel, message a member you share no channel with (a second client), `#new` creates a channel,
  `⌘↵` into the right pane, "Nothing matches", and the ⌘K fallthrough; screenshots against the
  mockup; `nativeFeelAudit` stays green.

## Out of scope

The phone (O4). A member directory or browsing everyone on the network (Ergo hides users who share
no channel; people appear only once you type their nick). Presence updates inside an open panel
(rows are a snapshot until the next keystroke or lookup). Multi-network search: one network per
request, the active one.

## Testing

- Unit (`open_panel.rs`): ranking and filtering with realistic channel and people sets, the empty
  query (online members only, open DMs left out, latest speaker first), a `#` query, joined
  channels, the new-channel row, the typed-nick row, the 50-row cap, topic prefixes; the lookup
  state machine (debounce generations, one in flight, latest wins, cached negatives); the
  big-network rule from ISUPPORT.
- Engine (papo-testing, `runtime/tests/open_panel.rs`): the empty query offers present members
  who spoke last first, never the away one or the one with an open DM; two panel opens within the
  cache window send one `LIST`; a 10-character unknown nick typed at 150 ms a key sends one
  `WHO`; a stale `WHO` reply doesn't add a row to another query; a known member sends nothing; a
  big network sends `LIST *term*` only after a pause and 3 characters; `JoinChannel` joins, or
  only focuses a joined channel.
- Real server (`crates/engine/tests/ergo.rs`, production-profile Ergo): the panel lists `#lounge`
  with its user count, confirms the always-on bot (sharing no channel) as away, and finds no row for
  a nick nobody has.

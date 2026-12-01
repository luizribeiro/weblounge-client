# 41 — Notification rules

Status: decisions N1–N7 by Luiz (2026-11-30). The proposal with mockups is
`docs/reference/notification-settings.html`; it is the source of truth for every surface below.
This overrides parts of designs 23, 24, 29 and 36 and the commands catalog, listed under
"Conflicts with signed-off text".

## Problem

weblounge.org is coming back, and the point of the comeback is a lively room that people hear
about. Today a person is told only about DMs and mentions, with no way to ask for more or less.
Three facts constrain any fix:

1. **Ergo decides every push, and its rule is hard-coded.** A channel line pushes only when
   `webpush.IsHighlight(text, account)` holds (`irc/channel.go:1439-1468`); a DM always pushes
   (`irc/handlers.go:2614-2627`). Ergo's webpush config has no rule knob (`irc/config.go:763-771`).
2. **A phone can't drop a push** (design 23 fact 4), so "every message" and mute must be decided
   by whatever sends the push, not by the device.
3. **Ergo's metadata is public.** It reports visibility `*` everywhere (`irc/metadata.go:61,77,93,
   102,124,163,185`), `metadataCanISeeThisTarget` returns true for any user (`metadata.go:228-237`),
   and WHOIS and MONITOR dump every key (`irc/server.go:681-685`, `irc/monitor.go:59-75`).

## Decisions (Luiz, 2026-11-30)

| ID | Decision |
|---|---|
| N1 | Rules live per account in Ergo metadata (`weblounge.org/notify`); a patch keeps the key owner-only, and the push path reads it. |
| N2 | weblounge.org defaults to Every message, and existing accounts switch to it. |
| N3 | Other networks default to Mentions & DMs. |
| N4 | A muted channel still notifies mentions; a muted DM notifies nothing. |
| N5 | The app icon badge counts what would notify. |
| N6 | Phone swipe left becomes Read · Mute · Leave (Close for DMs). |
| N7 | Phase 1 ships levels, mute and stacking. Timed mute, keywords, the bots switch and pause-all come later. |
| N8 | Leaving (PART) a channel deletes its exception from the key; closing a DM keeps the DM's, so a muted bot stays muted when it messages again. |
| N9 | The browser tab's favicon dot and "(N)" title count keep today's rule (DMs and mentions) and exclude muted conversations. Only the app icon badge follows N5. |

## Rules model and evaluation

One pure crate, `crates/notify-rules` (design 23's idea, kept), holds the types, the key codec,
the classifier and the decision. It has no I/O and no papo dependency, so the engine, the service
worker's wasm parser (`crates/push-payload`) and the iOS notification service extension all link
it. Names arrive already casefolded by the caller.

```rust
pub enum Level { Every, Mentions, Nothing }

pub struct Rules {
    pub level: Option<Level>,                            // None: the network's default
    pub conversations: BTreeMap<FoldedName, ConversationRule>,
}

/// Exists only when it differs from the default: `new(None, false)` is `None`.
pub struct ConversationRule { level: Option<Level>, muted: bool }

pub enum Conversation<'a> { Channel(&'a FoldedName), Direct(&'a FoldedName) }
pub struct LineFacts { pub own: bool, pub mentions_self: bool }
pub enum Outcome { Silent, Chatter, Mention, Direct }

pub fn decide(rules: &Rules, default: Level, conversation: Conversation, line: LineFacts) -> Outcome;
pub fn mentions_self(text: &str, folded_name: &str) -> bool;
pub fn decode(value: &str) -> Rules;
pub fn encode(rules: &Rules, previous: Option<&str>) -> Result<KeyWrite, Refusal>;
// KeyWrite = Set(String) | Delete; Refusal = Budget | NewerFormat
```

`decide`, most specific first:

1. Own line → `Silent`. Only PRIVMSG, NOTICE and ACTION lines in channels and DMs reach `decide`;
   joins, parts, quits, modes and server-buffer lines never do.
2. **DM:** muted → `Silent`. Otherwise the network level (`rules.level`, else `default`):
   `Nothing` → `Silent`, else `Direct`. A DM has no level of its own; a stored one is ignored.
3. **Channel:** `level` = the channel's override, else the network level, else `default`.
   - A mention: `Nothing` → `Silent`, else `Mention`. Mute doesn't stop it (N4).
   - Any other line: muted → `Silent`; `Every` → `Chatter`; else `Silent`.

`Silent` still counts as unread. "Nothing" overall with `#ops` on Every notifies `#ops` chatter;
a muted channel on Nothing notifies nothing.

`mentions_self` is Ergo's rule (`irc/webpush/highlight.go`) for one name: the text lowercased
character by character with the simple Unicode mapping (Go's `strings.ToLower`, so `İ` becomes `i`
and a final `Σ` becomes `σ`, unlike Rust's `str::to_lowercase`), the casefolded name found with `-`,
`_`, `|`, letters and digits as word characters, not inside a URL; letters and digits are Go's
`unicode.IsLetter`/`IsNumber` (general categories L and N). The engine calls it once per name: the
current nick, and the account when there is one. On weblounge.org they are the same: production runs
always-on `mandatory` (`~/weblounge/services/ergo.nix:132`, asserted in `concierge.nix:134`), and
Ergo then forces nick = account (`irc/client_lookup_set.go:111-125`), so Ergo's account check
already catches nick mentions. The engine's row highlight (`state.rs:5710`, nick only, its own token
rule) moves onto this classifier, as design 23 intended.

**Defaults when the key is absent:** level = the server's advertised default (below), no
exceptions. That is N2's migration: no account has the key yet, so everyone on weblounge.org gets
Every message without a write.

### Where a network's rules live

| Network | Source | Who applies them |
|---|---|---|
| Advertises ISUPPORT `weblounge.org/NOTIFY` (our Ergo) | the account's `weblounge.org/notify` key | Ergo's push path; engine, page and worker for counts and display |
| Anything else | a device record in `Space::Settings` | the open app only; push stays whatever that server does (N3 default Mentions & DMs) |

The device copy is a `notify` field, holding the same encoded string, in design 29's network
record `settings/network/<id>`. `<id>` is
`NetworkKey` when it lands (design 29) and the network label the push routes already use until
then (`crates/engine/src/pushed_messages.rs:14`).

## Wire format of the key

`METADATA * SET weblounge.org/notify :<value>`. Ergo caps key plus value at 350 bytes so a reply
fits one line (`irc/metadata.go:16,205-209`), so the value budget is **330 bytes** (the smaller
`max-value-bytes`, if advertised, wins; papo already enforces that one).

```text
value   = version *( SP field )
version = "1"
field   = name "=" [ item *( "," item ) ]      ; unknown names are ignored
```

| Field | Meaning |
|---|---|
| `l=a` / `l=m` / `l=n` | network level Every / Mentions & DMs / Nothing; absent = server default |
| `a=` | conversations on Every message |
| `m=` | conversations on Mentions only |
| `n=` | conversations on Nothing |
| `q=` | muted conversations (channels and DMs) |

Example: `1 l=a m=#ops q=#random,bender` (29 bytes). Items are names casefolded with the server's
casemapping (Ergo's `NameCasefolded()` and `nickCasefolded`; papo's `precis` feature matches it).
Names contain neither space nor comma, so neither needs escaping.

- **Canonical encoding.** Fields in the order `l a m n q`, items sorted bytewise, each name in at
  most one of `a m n`, `l` written only once the person has chosen a level, then any unknown
  fields (below). Rules that are all default with no unknown fields delete the key. Equal rules
  always encode to the same string, so a no-op change sends nothing.
- **Tolerant decoding.** Unknown field names and unknown level letters are ignored for evaluation.
  Empty tokens and empty items are skipped; a token without `=` is an unknown field; field names
  are case-sensitive; `l=` takes exactly one letter, so `l=a,n` is ignored, and an unknown letter
  leaves an earlier `l` in place; the codec never casefolds a name.
  An engine that rewrites the key keeps unknown fields verbatim, in their original order, after
  the known ones, and counts them against the budget; otherwise an older client would silently drop
  a field a newer one added, such as N7's keywords. A name in several level fields takes the last
  one in string order (a fixture case). A first token other than exactly `1` (so not ` 1`, `1x` or
  `10`) is unreadable: Ergo and the engine apply defaults, and `encode` over it is refused with
  `NewerFormat`, never overwritten ("Set by a newer weblounge").
  Additive growth (N7) uses new field names, so it never bumps the version.
- **Lifetime (N8).** The engine's own PART of a channel removes that channel from the key in
  the same coalesced write; closing a DM leaves the DM's entry. Stale channel entries therefore
  don't use up the budget.
- **Full.** A change whose encoding passes the budget is refused before sending, and the UI says
  "Too many exceptions on this network. Reset one first." About 30 exceptions fit.
- **Writes.** One write in flight per network; changes made meanwhile coalesce into the next. A
  change applies to the newest value the engine knows, which `METADATA SUB` keeps current, so two
  devices editing at once lose at most one round trip's edit. Ergo throttles own-metadata writes
  to 10 per 2 minutes per account (`default.yaml` `metadata.client-throttle`, `handlers.go:3364`);
  a `RATE_LIMITED` refusal retries after a backoff, and the local view stays optimistic meanwhile.

## Ergo changes

Two patches, each a branch of `luizribeiro/ergo` off v2.19.1, exported to `~/weblounge/pkgs/` by
`scripts/export-ergo-patches` like the others in `pkgs/ergochat.nix`, and each kept on the fork; not
offered upstream yet. `notify-rules` stacks on `private-metadata`, because its config check reads
patch 1's prefix list. This repo's test Ergo fetches the fork commits (below). The nick-highlight
change is not needed (see `mentions_self`); it stays only as the branch `push-nick-highlight`, kept
on the fork as a candidate.

### Patch 1: owner-only metadata keys

Config `metadata.private-key-prefixes: [ "weblounge.org/" ]`, default empty (stock behaviour).
For a user target, a key under a listed prefix is visible only to that user's own sessions
(the same `*Client`, which under multiclient is the account). Channel keys are unaffected.
Operators with the `metadata` capability don't see them either.

- One filter on the read side: `GetMetadataFor(viewer)` and `ListMetadataFor(viewer)` beside
  `ListMetadata` (`irc/getters.go:1044`), used by every non-owner read: GET (`handlers.go:3426`,
  which answers another user's private key with `FAIL METADATA KEY_NO_PERMISSION`, as the spec
  allows), LIST (`handlers.go:3442`), SYNC of a user, a channel's members and `*ALL`
  (`metadata.go:69-156`), subscriber fan-out (`metadata.go:33-52`, own sessions only), MONITOR
  online (`monitor.go:59-75`) and WHOIS (`server.go:681-685`).
- The visibility token for a private key is `private` wherever it was hard-coded `*`.
- Pre-registration metadata (`metadataUnregisteredHandler`) needs nothing extra: it is the
  owner's own buffer.
- Go tests: the prefix match, each read path for owner, other user and operator, and the reported
  visibility.

### Patch 2: the push path reads `weblounge.org/notify`

Config `webpush.notify-rules: { enabled: true, default-level: every }`. Enabling it requires
metadata on and a private prefix covering `weblounge.org/notify`; config load fails otherwise
(next to the expiration check, `config.go:1866`). An unset `default-level` is
`mentions`, stock Ergo's behaviour; weblounge.org sets `every`, so it advertises
`weblounge.org/NOTIFY=1,a`. When enabled, Ergo advertises ISUPPORT
`weblounge.org/NOTIFY=1,<a|m|n>`: the format versions it reads and the default level. The client
trusts server storage only with this token, which therefore also promises privacy.

- `irc/notifyrules`: parse and `Decide`, a Go mirror of the Rust crate, tested against the shared
  fixture, which lives here (below, Testing). Ergo never writes the key, so its part
  of the unknown-fields case checks that they leave decoding and decisions unchanged.
- The parsed rules are cached on the `Client`, refreshed when the key is set, deleted, cleared or
  loaded (`getters.go:981-1070`, `accounts.go:142`), so a push never parses.
- Channel (`channel.go:1446-1468`): per member, replace the `IsHighlight` gate with
  `Decide(channel.NameCasefolded(), mention)`, where `mention` is today's account check; skip on
  `Silent`. The outer gate (`channel.go:1407`) is unchanged.
- DM (`handlers.go:2614-2627`): skip when `Decide(Direct(details.nickCasefolded))` is `Silent`.
- Every visible push stays `UrgencyHigh`: the relay forwards normal urgency only to Mozilla
  (design 23, "Web Push urgency policy").
- Risk to measure, not fix now: a member's push queue holds 16 (`client.go:53`); a burst in a busy
  channel drops the overflow, which Ergo counts in `pushQueue.dropped`.

## Engine, UI and platform boundaries

- **papo** owns METADATA (`Client::metadata()`: `get`, `set`, `remove`, `subscribe`) and the
  `MetadataChanged` event. The engine subscribes after `Connected`, never through the builder's
  `metadata_subscriptions` (that fails the connection where the cap is missing). papo reports a
  `RATE_LIMITED` refusal as `Refusal::RateLimited` but without its retry-after: a papo ask.
- **Engine** owns, per network: the source (server when `Isupport::get("weblounge.org/NOTIFY")`
  and the metadata feature are present, else device), the decoded rules, the save state, writes
  and coalescing. It refuses server storage, deleting the key and falling back to the device, if a
  stored value comes back with visibility `*`. It evaluates `decide` for every live line and every
  read stub.
  - `EngineRequest::ChangeNotify { network, change }` with
    `NotifyChange = NetworkLevel(Level) | ConversationLevel { conversation, level: Option<Level> } |
    Mute { conversation, muted } | Reset { conversation }`. A DM `ConversationLevel` is a typed
    refusal. Each names the conversation (channel name or DM nick, casefolded) rather than a
    buffer, because a closed DM keeps its exception (N8) and has no buffer to name; `/mute`,
    `/unmute` and `/notify` resolve their buffer to that name.
  - `EngineEvent::NotifyRulesChanged { network, view }` with the level, default, source, save
    state (`Saved | Saving | Failed { message_key } | Full | NewerFormat`) and exceptions (channels
    then DMs, each with its level and mute). `Failed` carries an engine message key (offline, refused,
    storage unavailable) and means the change was undone. A change of one's own past the budget is
    refused on the request; `Full` is the state after a coalesced write no longer fits because
    another device grew the key meanwhile. Each `BufferProjection` gains
    `notify: { conversation, effective: Level, set: Option<Level>, network: Level, muted: bool }`;
    `network` is the network's level, so a menu's Default can name it without the UI resolving
    rules, and `conversation` is the name the rules use, so the UI links a buffer and its
    exception without casefolding names itself.
  - Read model (`crates/engine/src/read_model.rs:365-475`): `muted: bool` becomes the conversation's
    rule. `mentions(c)` = unread mention stubs whose outcome isn't `Silent`; the app badge (N5) =
    unread stubs whose outcome isn't `Silent`, summed; `BadgeKind` gains `Quiet` for a muted row,
    which a notifying mention still raises to `Mention`. The shared fixture
    `fixtures/read-state/read-model.json` goes to version 2.
  - Browser tab (N9, design 23 Badging): red and the "(N)" title count stay DM unread plus
    channel mentions, now leaving out muted conversations, even a muted channel's notifying
    mention. It is a separate projection from the app badge.
  - `NotifiableMessageReceived` (design 23 addendum) fires for any outcome but `Silent` and
    carries it, so the page can stack.
- **Platform**: the service worker and the iOS NSE classify a push with the same crate: the route
  record (`RouteMeta`, `crates/push-payload/src/format.rs:12`) gains the account and the current
  rules string so the worker can tell chatter from a mention. They stack (below); the page does
  the same for page notifications. The worker's per-conversation counts follow N5 by
  construction, since Ergo only pushes what notifies; the page seeds them from the engine's
  notifying counts instead of DM unread plus mentions.
- **UI** renders the engine's projections and sends `ChangeNotify`; it never evaluates rules.

### Engine behaviour settled in step 6

- **Device copy until the server keeps the rules.** The client ships before Ergo advertises the
  token, so rules set meanwhile live on the device. When a connection with the token finds the
  key absent and the device record holding rules, they replace the server's in the normal
  coalesced write, and the device copy goes once the server stores them. A key the server
  already keeps wins, and the device copy goes. A refused upload (budget, a server refusal, a
  public key) keeps the device copy for the next connection; a rate-limited one keeps it until
  the retry lands.
- **Retries.** A `RATE_LIMITED` write, a failed first read of the key and the removal of a public
  key retry after 15 s, doubling to 2 minutes, while the connection lasts.
- **Known gaps.** Edits waiting to be written when the key turns out public are dropped: the
  device takes over with what it holds. A PART that lands before the rules have loaded keeps
  the channel's exception, since there are no rules yet to edit.

### Engine behaviour settled in step 7

- **Before the rules load** counts follow Mentions & DMs with no exceptions, what stock Ergo
  pushes; once a network's rules load, every count is derived again.
- **Projection.** Each `BufferProjection` carries `mentions` (unread mentions whose outcome isn't
  `Silent`; in a DM every unread line that isn't), `notifying` (the app badge's share, N5),
  `tab_count` (the tab's share, N9) and `quiet` (muted with no notifying mention, design's
  `Quiet` badge). The row shows a quiet badge kind, labelled "N unread, muted", in the plain look
  until step 9 greys it.
- **The tab reads N9 literally.** Levels don't touch it: a channel on Nothing, or a DM while the
  network is on Nothing, still counts there unless muted. Muted conversations also stop turning
  the tab yellow.
- **Notifiable messages** are the live messages whose unread stub's outcome isn't `Silent`, so
  own, read, duplicate and early-deleted messages stay out exactly as they do from the counts.
  The page posts chatter like a mention until stacking, and its "N new messages" suffix counts
  `notifying`.
- **Classifier.** Besides the nick and account folded with the server's casemapping, the plainly
  lowercased spelling of each also counts: under rfc1459 `[` folds to `{` while people type the
  nick as shown, and `mentions_self` only lowercases the text. This differs from Ergo's push for
  such nicks on an rfc1459 Ergo, which weblounge.org isn't.
- **Commands** (moved here from step 9 so the journeys can drive the rules): `/mute`, `/unmute`
  and `/notify <level> [conversation]` act on the conversation typed in or an open one named; one
  that isn't open answers "Open that conversation first", an unknown level lists the four. They
  use `ChangeNotify`, so they work offline while the rules live on the device.

### Desktop controls settled in step 9

- **One path.** Mute, Unmute and a channel's level, from the row menu, the header bell or the
  palette, are registry actions (`notify.mute`, `notify.unmute`, the hidden `notify.set-level`)
  that submit `/mute`, `/unmute` or `/notify <level>` to the conversation they aim at, so
  refusals (full, newer format, offline) show as the composer notice, like Leave's.
- **Row look.** Muted: the panel's muted colour, never bold, a crossed-out bell after the name
  and the quiet count in `panel-border`/`panel-muted`; a notifying mention keeps the mention
  badge (N4). A channel whose own level is Mentions only shows `@`; one whose own level is Every
  message or Nothing shows no mark (the mockup draws neither). The row's accessible name adds
  "muted" or "mentions only" unless its badge already says "muted".
- **Row menu.** Mark as read, "Mute #name" (or "Unmute #name") with its bell icon, then the
  "Notify me about" group (`role="group"` named by its label, choices `menuitemradio` with
  `aria-checked`; Default carries the network's level as a quieter detail), then Leave. A DM's
  menu has Mute or Unmute before Close and no group. An open menu follows its conversation's
  projection, so it never shows a level the engine has replaced.
- **Bell.** Before the member toggle, for channels and DMs once their rules load; never for a
  server buffer. Muted or Nothing draws the crossed-out bell, Mentions only `@`, Every message
  the bell; a DM, which has no level, shows the bell unless its network is on Nothing. Its
  tooltip and name read "Notifications: Muted | Every message | Mentions only | Nothing". It
  opens the same menu component, ending at its end edge: the "Notify me about" group, then Mute
  or Unmute; a DM's has only Mute or Unmute. The menu's name, "Notifications for #name", carries
  the conversation; the mockup's "#name notifies you about" label would be uppercased by the
  section font, which misreads a case-sensitive IRC name. The phone shell's header gets its bell
  in step 10.
- **Palette.** "Mute conversation" or "Unmute conversation" acts on the open conversation, and
  "Notification settings" opens Settings on Notifications.

### Stacking

- `Chatter` from one conversation shares one notification, replaced as lines arrive, with design
  23's `· N new messages` suffix. It sounds only after a quiet spell: when that conversation's
  previous chatter notification is older than **5 minutes** (`QUIET_SPELL` in the crate) or was
  read or dismissed since.
- `Direct` and `Mention` never fold into the chatter stack and always sound. Notification data
  gains `stream: chatter | alert`; the logical collapse key becomes conversation plus stream, so
  cleanup of chatter never closes a mention. A conversation's alerts keep design 23's existing
  per-conversation collapse with count.
- Close-on-read is unchanged: a mark closes both streams.
- Unverified: whether the iPhone home-screen web app honours a silent replacement. If it doesn't,
  every chatter line there sounds, and mute is the answer. Device check V8.

### Stacking settled in step 11

- **One rule, three copies kept equal.** `notify-rules` owns `QUIET_SPELL`, `Stream` and
  `sounds`; the iOS extension calls it through `weblounge_chatter_sounds`. The page and the service
  worker share a TypeScript copy (`app/src/platform/push/notification-stacking.ts`) whose test runs
  the same cases as the crate's, `fixtures/notify/stacking.json`.
- **Quiet spell.** A chatter line sounds unless its conversation still shows chatter whose line is
  less than 5 minutes older, by server times. "Still shows" is what the platform lists: the
  worker's `getNotifications()`, the page's open notifications (`onclose` forgets a dismissed
  one) and the extension's delivered notifications, so a read or dismissed stack sounds again. A
  scan that fails sounds.
- **Push path.** `push-payload` marks a pushed line chatter when it is in a channel and
  `mentions_self` finds neither the route's nick (lowercased) nor its account; DMs, mentions and
  invites alert. The iOS route record has no account, so the extension matches the nick, which
  production's mandatory always-on makes the account.
- **Tags and counts.** Notification data carries `stream`; one shown before stacking reads as an
  alert. Alerts keep `<label>/<buffer>`, so design 23's per-conversation collapse is unchanged;
  chatter uses `<label>/<buffer> chatter` (IRC names have no spaces). The worker's superseded
  cleanup closes only the current stream's older notifications. Counts stay per conversation, so
  a mention's suffix counts the chatter before it.
- **Web.** A sounding notification sets `renotify` (a same-tag replacement alerts only with it)
  and a quiet one `silent`; the spec forbids both together
  (https://notifications.spec.whatwg.org/#show-steps). Chrome honours tag, `renotify` and
  `silent`. Firefox replaces by tag but has no `renotify`; `silent` since 132. Safari has no tag
  replacement (https://webkit.org/b/258922, so the worker closes the older one itself, design 23)
  and no `renotify`; `silent` since 16.6 on the Mac, and MDN lists none on iOS, although WebKit has
  handed `silent` to the system since 263184@main (https://webkit.org/b/254562). Device check V8.
- **iOS app.** The extension can't drop a push (design 23 fact 4) but may change the content
  before it shows: a quiet line gets no sound and `interruptionLevel = .passive` (added to
  Notification Center without lighting the screen). It removes the conversation's earlier
  delivered chatter with `removeDeliveredNotifications`, as it already does for re-deliveries.
  `threadIdentifier` stays the conversation, so a channel's chatter and mentions group together.
- **Mac app.** Its `Notification` shim ignores `silent` and posts without a sound, so stacking
  there only replaces by tag, and each replacement may show its banner again (unchecked).
- The push parser's wasm budget rose from 160 to 208 KiB for `mentions_self`'s Unicode tables.

## UI surfaces

Drawn in `docs/reference/notification-settings.html`; follow it.

- **Settings → Notifications** (`app/src/features/settings/NotificationsSettings.tsx`,
  `MobileSettings.tsx`): "Notify me about" per network (one row with one network), then
  Exceptions (every non-default conversation with Reset; on the phone each opens its picker), then
  the existing This device rows. The section now shows on every platform. The phone root row reads
  the level, or "Push off" when this device's push is off.
- **Sidebar rows** (`app/src/features/sidebar/SidebarRow.tsx`): muted = dimmed, crossed-out bell,
  grey count; Mentions only = an `@` mark; DM mentions keep the accent badge.
- **Context menu** (`app/src/ui/ContextMenu.tsx`): stays flat. Items gain an optional `checked`
  (rendered as `menuitemradio`) and a group label, for "Mute #x" and the "Notify me about" group
  (Default with its resolved level, Every message, Mentions only, Nothing). A DM's menu has only
  Mute.
- **Header bell** (`app/src/features/conversation/ConversationHeader.tsx`, desktop and phone
  landscape): bell, `@` bell or crossed-out bell, tooltip "Notifications: <level>", opening the
  same choices.
- **Phone**: swipe Read · Mute · Leave/Close (N6, `app/src/shells/mobile/mobile-row-swipe.ts`),
  Unmute on a muted row; the full swipe still leaves or closes. The long-press sheet
  (`MobileChatActionSheet.tsx`) gains Mute and "Notifications ›"; that picker page also opens from
  channel details (`MobileChannelDetails.tsx`); a DM's shows only the Mute switch.
- **Commands** (design 14 registry): `/mute [conversation]`, `/unmute [conversation]`,
  `/notify every|mentions|nothing|default [conversation]`. `/notify` with a level in a DM answers
  "Direct messages only have Mute"; `/mute` in a server buffer answers "Only channels and direct
  messages can be muted". ⌘K gains "Mute conversation" and
  "Notification settings".
- **Copy** where rules are device-only: "On this network these apply while weblounge is open."

## Build order

Each step is one agent's task and ships with its tests and, where a user can see it, a Playwright
journey.

1. **Crate.** `crates/notify-rules` (codec, `decide`, `mentions_self`, budget) and the fixture
   copy with its flake check, Rust tests. `QUIET_SPELL` arrives with stacking (step 11).
2. **Ergo patch 1** on the fork, Go tests.
3. **Ergo patch 2** on the fork (stacked on 1), Go tests including the fixture copy.
4. **Test Ergo.** One `nix/` derivation builds Ergo from the fork commits for `nix/ergo.nix`,
   `nix/ergo-weblounge.nix` and `nix/push-e2e.nix`, with the two config blocks on; the fixture
   check already exists (step 1). Also make the test profiles' always-on match
   production's `mandatory`: `nix/ergo-weblounge.nix:28` and `nix/push-e2e.nix:226` say `opt-out`
   and `nix/ergo.nix:38` says `opt-in`. Without it nick = account and metadata persistence (Ergo
   saves metadata only for always-on clients, `getters.go:981-987`) differ from production, so
   e2e results would too. Fix the specs that assumed otherwise.
5. **Relay.** Raise `MAX_HELD_PUSHES_PER_ACCOUNT` (100, `crates/push-relay/src/db.rs:26`; overflow
   drops the oldest, possibly a DM) to 1000. The relay's nginx limits need no change (Server asks).
6. **Engine rules.** Source detection, read/subscribe/write/coalesce, device fallback, requests
   and events, the visibility check.
7. **Engine counts.** Read model and app badge (N5), `Quiet` badges, the classifier swap, the
   `/mute` `/unmute` `/notify` commands (moved from step 9),
   `NotifiableMessageReceived` outcomes. Visible in the sidebar and badge, so it ships a journey.
8. **Settings → Notifications**: level and Exceptions, desktop and phone.
9. **Desktop**: sidebar look, context-menu items, header bell, palette.
10. **Phone**: swipe Mute, long-press sheet, Notifications picker page.
11. **Stacking**: service worker, page and NSE; then device check V8.

The client can ship before the server: without the ISUPPORT token weblounge.org stays
device-local with Mentions & DMs, which is what stock Ergo pushes.

## Out of scope (N7 and beyond)

Timed mute (F57), keywords (F58), the bots switch (F59; bots notify like anyone until then),
pause-all (F60; the phone's Focus covers it), more exceptions than one key holds (F61), DM mutes
that follow a renamed peer (keyed by nick today), per-sender rules, quiet hours, push on networks
whose server doesn't enforce these rules, Android APK (F18) and Mac push (F41).

## Testing

- **Shared fixture**, owned by Ergo: `irc/notifyrules/testdata/cases.json` in `luizribeiro/ergo`
  (schema in `README.md` beside it), pinned at `131ef8e3`. This repo keeps verbatim copies of
  both in `crates/notify-rules/tests/fixtures/`; the flake check `notify-rules-fixture` fetches
  the pinned files and fails when a copy differs. Versioned, cases as data: decode,
  canonical encode, `decide` and `mentions_self` cases, including unknown fields, unknown
  version, duplicates, a rewrite that keeps unknown fields verbatim and in order after the known
  ones (Rust checks the re-encoded value; Go checks the same value decodes and decides as without
  them), budget overflow, muted mention, DM under Nothing, overrides above and below
  the network level, URLs and word boundaries. Rust (`crates/notify-rules`) and Go
  (`irc/notifyrules`) both run it.
- **Rust units**: the crate; engine source detection, coalescing, rate-limit retry, visibility
  refusal and device fallback with `papo_testing::wire()`; read-model fixture v2; worker stacking
  and quiet spell in `push-payload`.
- **Go tests** in each patch, as listed above.
- **Playwright against local (patched) Ergo**: change the level in Settings and see a hidden DM's
  page notification stop; a second context of the same account sees the change live and after
  reload; mute from the context menu dims the row, greys its count and drops it from the badge,
  while a mention there still notifies; `#ops` on Every under Nothing; the header bell; `/mute`,
  `/unmute`, `/notify`; phone swipe, sheet and picker; another account's `METADATA GET` of our key
  is refused. The push VM test (`nix/push-e2e.nix`) checks chatter pushes, muted channel and DM
  don't, a mention in a muted channel does.
- **nativeFeelAudit** and its idle/hidden checks stay green for the sidebar, menu, bell, swipe,
  sheet and Settings; screenshots compared with the mockup before merge.

## Server asks

1. **SV8**: deploy Ergo with both exported patches and the config
   `metadata.private-key-prefixes: [ "weblounge.org/" ]`,
   `webpush.notify-rules: { enabled: true, default-level: every }`.

No relay limit change is needed, although one channel line now becomes a push per member per
device. The per-home zone (`push_relay_homes`, `~/weblounge/services/push-relay.nix:120-131`) keys
our own Ergo, on loopback and credenza's IPv4, by an empty string, which nginx doesn't count, so it
limits only foreign homes; `tests/e2e/push-relay.py` there asserts this. What applies to us is the
per-route limit, 5 r/s burst 100 per device, which is ample.

## Conflicts with signed-off text

- **Design 23.** Goal "v1 has no settings" and the non-goal "rule editing" end here. "One rule for
  mentions" said Ergo stays unpatched; Ergo now reads the rules (its mention rule stays the
  account). "Rules data model" (Matrix-shaped list, scopes, device `AppBadge`) is replaced by the
  smaller model above; it grows by new fields. "Never store rules in `draft/metadata-2` on Ergo" is
  answered by patch 1. The deferred "where rules live" is decided: a metadata key, not a vendor
  command. Badging's "app badge = sum of mentions" becomes N5, and the addendum's "which messages"
  becomes "any outcome but `Silent`".
- **Design 24.** "`mentions(c)` … 0 when muted" and §3's "muting changes the projected mention
  count to zero" conflict with N4: a muted channel's mentions count. §3's app badge becomes N5.
- **Design 22** (`22-storage.md:43`, "no settings sync") and **design 29** D9: notification rules
  are account state on servers that support it, not a device setting. Design 29's
  `AppSetting::NotifyAbout(Alert)` (never built) becomes per-network rules outside `Settings`; its
  "applies to every network" and its out-of-scope "server-side notification rules, per-network
  notification overrides" are overridden. D11 still holds (conversation choices are made in the
  conversation), but Settings now lists them under Exceptions.
- **Design 36.** The page row's description "direct messages and mentions" becomes "what you're
  notified about"; its out-of-scope "Notify me about" is this design.
- **Commands catalog.** `/notify` was MONITOR's command and `notify-level` the buffer level with
  `all|mentions|none`. Now `/notify every|mentions|nothing|default` sets the level, and MONITOR is
  `/monitor` (alias `watch`).

# Plan and progress

The single place a fresh session reads to know where the project stands. Update it in the same commit that completes a task. The Roadmap below is the short view: keep it current, moving an item to Done (with the date) in the same commit that finishes it, and keep detail in the sections further down.

Releases and deploys follow `docs/RELEASING.md`.

## Roadmap

### Now
- Main is `86651352`; the beta deployment runs `13b8229d`. Main is ahead by the row-remount fix, the
  near-black viewer scrim, the filter-chip test fix and the desktop 0.1.2 release.
- Done and live: desktop wrapper phases 1 and 2 (design 27, Dock badge and page-posted
  notifications), conversation closing, the ⌘K switcher and command palette, inline images, the
  image viewer, image uploads (design 31) and Settings slice 1 (design 29).
- Next: buffer events 6, 8, 9 (F1).

### In progress
- Mac app ⌘W closes the current conversation (branch `mac-cmd-w-close-conversation`; design 14
  "Closing the current conversation", design 27). Page and wrapper are built. The page must reach
  beta before a wrapper release, because an older page ignores `buffer.close`, so ⌘W would do
  nothing. Open: CI, the built-app manual check after the beta deploy, and a desktop release.
- v0.4.0 feedback (Luiz, branch `v040-feedback`). (1) Enter on the ⌘W Leave confirm dismissed it:
  the alert dialog focused Cancel on open. Every confirmation now opens on its action, so Enter
  accepts and Escape cancels (design 15), including the upload replace question. (2) The open
  panel's empty state lists online channel members without an open DM, latest speaker first
  (design 42 O5). Open: CI, merge, beta.
- Four new themes: Modern, Terminal, Retro and Black (OLED pitch black); each sets `viewerScrim`
  to `rgba(0,0,0,.92)`. Design 08, design 29.
- Bot icon instead of the presence circle on bot DM rows in the sidebar, and the network's online
  indicator aligned with the prefix column of the rows below it. Design 09.

### Backlog
One list for everything deferred or open; move an item to Done recently (dated) in the commit that
finishes it, and add new items here, not in another list. IDs are stable; detail lives where the
pointer says. "Memory" is the maintainer's session notes, not the repo.

#### Decisions waiting on Luiz
- DL1: close a conversation's push notifications in the notification centre when it is opened. On hold until a device test shows why iPhone notifications are blank. Design 23.
- DL2: show a subtle "checking connection" hint during the 4s foreground probe on return to the foreground (none today). Design 03.
- DL3: re-allow codex launches via an allow rule in `.claude/settings.local.json` (the classifier denies the tmux launch). Memory.
- DL4: notification title format for channels (offered, unanswered). Design 23.
- DL6: telemetry; the design is agreed, do not build it without talking to Luiz. Memory.
- DL7: which shell tablets and iPad (with trackpad) get; mobile shell for now. Design 09, design 10.
- DL8: small unanswered design questions: notice form `-nick- text` vs `<nick>` (design 15); whether durable drafts roam through an account service, and `/topic` with no text (design 13); account-wide push lease vs activity-based lease (design 23 decision 6).
- DL9: papo gaps, on the papo agenda: typed `mute`, `BanTarget`, `motd()`/`whowas()`, typed CTCP are "later" in papo; search waits (soju-only); stabilise `unstable` in the order bouncer, persistence, webpush; ordered endpoint failover; filehost EXTJWT; a typed METADATA `RATE_LIMITED` refusal with its retry-after (design 41). `docs/design/commands-catalog.md` §Gaps, design 03.
- DL10: should the sidebar and phone header wordmark also say "weblounge β" on beta? Only the tab and window title do today. Design 37.
- DL12: the native build number. The shells publish their displayed version (`0.2.0+3`) but not `CFBundleVersion`, so About shows no build number; adding it needs a new native build. Design 38.

#### Features
- F1: buffer events 6 (invites with Join, renames, notes), 8 (tombstones, "Unverified", "Not sent, Retry"), 9 (server buffer: `Connected` and the MOTD card are done (B47); `Reply`, `Raw`, the DM identity notes and §5's local-line anchors remain). Design 26.
- F2: buffer events 10 to 12: netsplit, cut-off multiline (needs a papo bump), send-path correctness. Design 26.
- F3: the "Messages may be missing" gap line has no Retry button. Design 26, design 05.
- F4: desktop wrapper phase 3, seamless title bar. Direction agreed by Luiz 2026-11-15 except split view (decision 2). Design 35. The web side is built (window-controls state, sidebar lights row, header inset and drag regions, theme and background calls; `window-controls.spec.ts`); the wrapper side (`window.rs`, `shell.rs`'s `windowControls`, the capability) and the built-app manual checks (light alignment, whether `resize` fires after the full-screen transition) remain. The topic stays a drag region (decision 7).
- F5: 7d mobile/PWA polish, 8 production-profile perf scenarios, 8b end-to-end perf. Milestone 2 tasks below.
- F6: image viewer later: move between a conversation's images, Android back closes it, Copy link and Save in Tauri, Open original; close when the image's row is virtualised away fades instead of shrinking. Design 30 §Later.
- F7: natural-size cache in the engine's `Space::Cache` (needs a protocol request and records) and `filehost_origin` persisted in the chat-list snapshot. Design 30 §Later.
- F8: UI to forget remembered upload hosts (`ForgetUploadApprovals` exists, nothing calls it), in Networks settings. Design 31.
- F9: uploads beyond v1: Attach button (the `/file` picker and drag and drop are done), several images, arbitrary files, offline outbox, native Tauri uploader, `NSCameraUsageDescription` for the iOS app's picker (design 33). Design 31 §Out of scope, design 13.
- F10: Settings beyond slice 1: Networks, Notifications, keyboard rebinding, quiet hours and per-sender rules, per-network overrides, search, import/export, cross-device sync, onboarding, native macOS Settings window. Design 29 §Out of scope. (The push switch is done, design 36.)
- F11: link previews (cards, proxy, per-channel toggle, Tauri direct fetch, link shimming of outbound clicks, IRCv3 previews extension); paused, and the "images from other sites" switch is left out of Settings. Memory, design 30, design 29.
- F12: animate phone chat-list reorders (row slides to top); parked as finicky. If revisited: moved row, new row, off-screen row, bursts, reduced motion. Memory.
- F13: keyboard follow-ups: rebinding and conflict UI, context-menu projections, native mobile shortcut bridges, optional Vim preset; palette commands with typed arguments stay hidden. Design 14 §Later, Known limits.
- F14: split view on desktop: page notifications count only the focused pane as on-screen. `docs/reference/split-view.md`, design 23 addendum.
- F15: reactions and replies beyond F26 and F27: custom emoji text, Activity indexing, redaction interactions, moderation. Design 25.
- F16: platform later bucket: search, around-message jumps, persistent timelines and history tails, offline read-marker queue, durable send queue, native TCP/TLS and Tauri iOS/Android, soju import, bouncer and Web Push after the `unstable` decision, remote engines. Designs 02, 03, 05, 17, 22, chat-list-snapshot.md.
- F17: desktop release: in-app updater (signed Tauri feed), Intel/universal build, Windows and Linux, release builds in GitHub Actions (needs signing secrets). Design 28 §Later.
- F18: push later: urgency filtering, app rate limits, stable network identity, an unmocked Ergo to relay to push-service delivery test, APNs/FCM/UnifiedPush for Tauri, a hosted members-only soju bouncer. Design 23 §Later.
- F19: keyboard-open animation is off by default until Luiz approves a video; may return once glitch-free. Memory.
- F20: multi-network generality: uploads, inline images and previews key off per-network capabilities, never weblounge hosts; hosted-web CSP `connect-src`/`img-src` list only weblounge hosts, so other filehosts need a CSP decision. Design 30, design 31.
- F21: perf harness later: scroll/history, reconnect, navigation, six-pane, idle, hidden-tab and soak scenarios; memory targets (220MiB web, 350MiB desktop RSS); real-device and soju profiles; CI runner class. Design 21 §Later.
- F29: message redaction follow-ups. A redaction that arrives while no page is open cannot close
  its pushed notification, and the push log keeps the deleted body. A message deleted while this
  device was offline stays in a restored chat-list preview until history reloads, and its unread
  stub counts until a later mark covers it. A stub already evicted past `MAX_STUBS` stays behind the
  99+ gap. Operators deleting other people's messages, and a reason field, are out of scope. When
  replies (F27) land, a reply to a deleted parent shows a "Deleted message" quote. Design 32. Ergo removes a deleted message from history and keeps no tombstone, so a client that missed the live REDACT just never sees the message again; a message already on screen during a disconnect stays until reload.

- F28: a phone push still blocks one frame on mounting the conversation (~65-80ms at 1x, ~100ms at
  4x on Pixel 7 Chromium): row components plus a TanStack store update per measured row, for the
  20 visible rows and the 24-row mobile overscan the keyboard motion needs. Candidates: mount with a
  small overscan and widen it once the slide settles; batch the virtualizer's per-row notifies.
  The two-frame start-state wait (design 15) adds ~33ms more per push; dropping it for a style flush
  is a design change for Luiz. `app/e2e/mobile-push-budget.spec.ts` guards the tap frame.
- F27: replies: the one-line parent quote above the reply (activating it scrolls to and highlights the parent; a missing parent is fetched around its msgid; a deleted parent says so); the composer "Replying to <nick> <text>" bar, cancelled with × or Escape; the channel wire prefix "<nick>: ", hidden in our view; no swipe-to-reply. Design 25. Engine done: rows keep papo's saved reference, and a row without one (pushed) is projected `inert` and offers no react, reply or delete until the server repeats it; each confirmed line of a split own send saves its own `SentLine::return_address()`, keeping the send's audience (an ops-only `@#chan` reply stays ops-only), while a send with any unconfirmed line stays one row without ids and offers none (engine tests in `runtime/tests/split_send.rs`; no Playwright journey: splitting needs a send past Ergo's default multiline `max-bytes` of 4096, and stock fakelag holds its batches past the e2e IRC client's 5s wait); `SubmitInput.reply_to` sends through `client.reply` with the channel prefix; `NetworkProjection.can_reply` follows `Feature::Replies`; `MessageProjection.reply` is Loaded, Loading, Fetched (from `history().message`, inert), Deleted or Unavailable, and the prefix is hidden whenever the parent's author is known. Ergo keeps no tombstone, so a parent deleted before we saw the reply shows as unavailable. UI done: `ReplyQuote` sits above the reply in the text column (desktop grid row 1; phone a quote area above the time and nick, and a reply always starts a phone group): a loaded parent is a button that scrolls to the parent and flashes it in `--wl-color-mention-bg`, a fetched parent is an inert quote, and loading, deleted and unavailable say so; the size estimate counts the quote line. Reply sits after Add reaction in the desktop toolbar, in the row's More menu and first in the phone sheet, offered only on `can_reply` networks for addressable rows. The composer's "Replying to <nick> <text>" bar (`ReplyBar`, one draft per conversation in `reply-drafts.ts`, owned by `ResponsiveShell`) changes the placeholder to "Reply to <nick>", marks the parent row, cancels with × or Escape, and clears after any successful send unless a newer reply replaced it; `onSend` passes the parent as `reply_to`. Playwright: `app/e2e/replies.spec.ts`, `app/e2e/replies-phone.spec.ts`; review shots `app/e2e/replies-screenshots.spec.ts` with `WEBLOUNGE_REPLY_SHOTS=1` write `screenshots/f27/`. Open: phone review shots; a reply sent with an attachment keeps the reply it started with even if cancelled during the upload.
- F30: browser history on the hosted web UI only: switching conversations pushes a history entry so Back/Forward move between conversations; not in the installed PWA (display-mode standalone), not in the Tauri apps, and not in the phone layout. Needs a short design. Luiz on IRC, 2026-11-15.
- F31: Settings → Account, shown only on a hosted deployment (it signed in through the members' site, whose origin is the OAuth issuer): a "Members site" row linking to members.weblounge.org (opens externally; `target="_blank"`, which the Tauri shells send to the browser) to manage the account and invite people, and "Sign out", confirmed with the InlineConfirmation bar. Signing out removes every `weblounge.*`/`weblounge:` key from local and session storage except the device's own (appearance, deployment config, emergency-switch markers, debug flags; `hosted/member-storage.ts`), withdraws delivered notifications, counts and the badge, signs push out at the relay, sends `expire_hosted_authentication` (unregisters the IRC push route, QUITs, clears the engine's Cache space), marks the device signed out and reloads; launch then shows "You're signed out." with Sign in (the OAuth redirect) instead of fetching a session token, and other tabs land there too. Playwright: `app/e2e/account-settings.spec.ts`, `app/e2e/account-settings-phone.spec.ts` (Pixel 7 and iPhone WebKit). Open: the members' session itself stays signed in, because concierge's `/signout` only accepts the members site's own origin, so Sign in comes straight back as the same member; ending it needs a concierge endpoint the web clients may call with credentials (like `/oauth/session-token`), then the device marker could go. Luiz on IRC, 2026-11-15 and 2026-11-25.
- F32: parked: notify when a watched person comes online (MONITOR). Luiz: hold for now. Luiz on IRC, 2026-11-15.
- F34: show who reacted: desktop tooltip on a reaction chip ("alice, bob and 3 others"); phone placement undecided (Luiz doesn't want it always shown; candidate: long-press a chip). Design 25. Luiz on IRC, 2026-11-15.
- F35: animate the phone message action sheet (slide up and down like a native iOS sheet). Design 25. Luiz on IRC, 2026-11-15.
- F36: Tauri iOS app distributed through TestFlight (120Hz scrolling). Apple Developer account exists; push (APNs) required for the first TestFlight build; builds on the weblounge-desktop Mac; design 33. Related F16, F18. Luiz on IRC, 2026-11-15. Status: spikes S1 (APNs token hook) and S2 (content-process reload) answered in the simulator; S3 (120 Hz) waits for the iPhone; the darwin dev shell builds the iOS app. M1 (the shell) is built: `apps/tauri/gen/apple` is the committed Xcode project (dev `org.weblounge.ios.dev` from `tauri.ios.conf.json`, release with `--config tauri.ios.release.conf.json`; the icon set, App Group and keychain group follow `$(PRODUCT_BUNDLE_IDENTIFIER)`), and the dev app loads the concierge in the simulator. The NSE (M3) must derive its App Group and keychain group from the app's identifier, not its own. The page maps the wrapper's `kind: "ios-app"` to the `tauri-mobile` target. Step L1 done: `push-payload` decrypts (RustCrypto, not `ece`), parses and formats through `prepare_notification`; the service worker calls it through wasm (budget now 160 KiB) and a staticlib C ABI is ready for the NSE; `cargo check --target aarch64-apple-ios` and linking wait for the Mac. Step L3 done: in the iPhone app the page keeps the badge, counts and delivered notifications through the native commands, opens `weblounge:open-route` taps and the launch route after draining `take_pushed_messages` into the engine cache, and takes foreground from `weblounge:lifecycle` plus visibility. Its push registrar reads `push_permission` at launch, registers the APNs `push_target` (again on each `weblounge:push-target`) as the relay's `{platform: "apns", token, environment}`, keeps route keys in the keychain through `create_route_keys`/`drop_route_keys`, and shows the notification prompt whose "Turn on" alone calls `request_push_permission` (`e2e/ios-app.spec.ts`, the hosted-mode registration test, stub in `e2e/ios-shell-stub.ts`). Pending a device check: the standalone-only CSS (`platform.css` WebKit 301108 min-block-size workaround, `styles/splash.css` 100lvh) and whether WKWebView hides the page on backgrounding. Step L2 done: the push relay delivers to APNs once the server sets `PUSH_RELAY_APNS_KEY_FILE`, `_KEY_ID`, `_TEAM_ID`, `_TOPIC_SANDBOX` (`org.weblounge.ios.dev`) and `_TOPIC_PRODUCTION` (`org.weblounge.ios`) (step L4, `~/weblounge`); without them it answers 501 to APNs registrations as before. Step M2 done: the iOS shell implements every native-bridge command through a Swift Tauri plugin (`apps/tauri/ios-shell`, which adds the APNs callbacks to tao's `AppDelegate`), dispatches `weblounge:open-route` (or loads the route on a cold launch), `weblounge:push-target` and `weblounge:lifecycle`, and grants the commands to the hosted page on iOS only (`remote-page-ios`); route secrets, route metadata, counts and the pushed-message queue live where `ios-shell/ios/Sources/Shared/SharedStorage.swift` says, which the NSE (M3) compiles too, with its Info.plist naming the app's App Group and keychain group (`WebloungeAppGroup`, `WebloungeKeychainGroup`). Verified in the simulator; pending a device check: the token, cold taps and the background task. Shell polish: WebKit already sets the scroll view's inset adjustment to `.never` for the app's `viewport-fit=cover` page (and `.always` for the members sign-in page, which lacks it), so the shell doesn't override it; the web view's underlay and the status bar style follow the page background that `ios-shell/ios/Sources/PageBackground.swift` reports, and on iOS the shell injects neither the desktop `Notification` shim nor the badge polyfill, registers no desktop notification commands, and grants the hosted page only the ten native-bridge permissions (`remote-page` is macOS-only). Step M3 done: the Notification Service Extension (`gen/apple/NotificationService`, target `weblounge-notifications`, `<app id>.notifications`) links `push-payload`'s staticlib, which Xcode builds with cargo before the extension, and shows the decrypted title and body grouped by conversation, the `· N new messages` line and the badge from the App Group counts, queues the pushed message, withdraws what a remote `MARKREAD` covers, and flags the route in `route-needs-reregistration.<routeId>` when its keys no longer decrypt. The page reads those flags through `routes_needing_reregistration` whenever it refreshes the push target (launch and each foreground) and registers each flagged route again with new keychain keys, the path the web worker's `needsReregistration` takes; dropping the old keys clears the flag. Open: a release build must also set `TAURI_WEBLOUNGE_APP_IDENTIFIER=org.weblounge.ios`, because Tauri's `--config` switch rewrites only the app target; an extension can't choose the request identifier, so design 33's msgid-as-identifier doesn't hold and a re-delivery instead withdraws the earlier copy with the same `messageId`. `simctl push` never runs an extension, so the hosted `weblounge-notifications-tests` scheme drives it inside the dev app (build the app with `cargo tauri ios build --debug` first). Pending a device check: real APNs delivery through the extension. Step M4 built: the TestFlight release script `apps/tauri/release/release-ios.mjs` (design 33 "Release script"), the rustup stand-in `apps/tauri/scripts/ios-path/rustup`, and file-timestamp (`C617.1`) declarations in both privacy manifests. An unsigned release build carries the right identifiers, versions and App Group in both bundles. Signing waits for Luiz: Xcode on the Mac has no signed-in account and the keychain no Apple Development or Distribution certificate; the release App IDs, App Group, App Store Connect record and upload API key may not exist yet. App Store Connect validation: a signed build 2661 failed with 90207 (Tauri's empty `assets` folder in the app) and 90360 (no `CFBundleDisplayName` in the extension); with both fixed, `altool --validate-app` passes, and the script now refuses an IPA with either problem and validates before uploading.
- F37: IRC bot that is an LLM agent with tool calling and read access to our repos, filing GitHub issues (GitHub account bender-rodz, IRC account bender); lives in weblounge-server; design before any work. Luiz on IRC, 2026-11-15.
- F38: bold the matched characters in ⌘K switcher and command palette rows, so the fuzzy ranking explains itself (option D of the omnibar column audit). Needs match ranges from `fuzzyScore`. Design 14 §Omnibar rows. Luiz, 2026-11-16.
- F39: guard against sending an agent prompt to a person's DM. Luiz switches windows a lot and sometimes assumes the open DM is an agent's. Proposed batch: remember each DM peer's bot flag once seen, plus a "This is an agent" switch for accounts that never set it; give agent DMs a coloured composer edge, a robot icon and a "Prompt <nick> (agent)" placeholder, and show the robot icon in ⌘K; ask once, using the existing InlineConfirmation bar, on the first send to a person after coming back to the window, when an agent was prompted recently. Open question: ask on every return, or only when the text looks like a prompt. Proposals: https://claude.ai/artifact/AsgSpHnEFyfV3LuCUkPJ64. Luiz, 2026-11-16: not important, backlog only.
- F40: page (tab) notifications still format chat text, tags and routes in TypeScript (`page-notification-format.ts`), beside the Rust formatter the service worker and iOS share; move them onto `push-payload` (lazy wasm in the page, or the engine) so all three can't drift. Design 33.
- F44: phone copying beyond the sheet's whole-message Copy text: a Select text reader, Copy link, copying several messages. Skipped by Luiz's decision (2026-11-17, F43): the phone stays as it is. Audit: design 15 "Selection and copy".
- F45: transcript rows as a single tab stop with roving focus (arrow keys between rows), so keyboard users can reach every row's Copy text and actions without Tabbing through every message; it touches the reaction focus restore. Design 15.
- F41: Mac app push (APNs while the app is closed), like the iOS app. Until then the Mac app's Settings → Notifications has only the while-open "Notifications" switch (design 36 "Notifications where push isn't available"). Related F18, F36. Luiz, 2026-11-17.
- F46: explain the unverified-sender marker (feedback #27). Done in 47d92e5b and 527f7a34. The engine now says why a DM row's sender is unverified (no account, an account this connection can't prove, a different account, can't verify, or a notification that named another sender), and the "?" is a button: a hover hint on desktop, a popover on click, a sheet on the phone (where the "?" is now visible too).
- F48: n.e. theme from pgray.dev and neutral.engineering (feedback #36). Done in 61c08735.
- F49: in the n.e. theme, the chair mark flips to the blob (Noto's neutral face) on click or tap, and back. Done in 7f5e6f39; `app/e2e/chair-flip.spec.ts`.
- F47: favicon yellow for unread, red for mentions (feedback #34). Done in 68b552de. Grey (disconnected) outranks yellow; design 23 Badging.
- F50: /kick (feedback #39). Added in b1468378 (with ee3fd781 and 7ae74580): `/kick <nick> [reason]` (alias `k`) kicks from the focused channel through papo's `Client::kick`, completes nicks after a typed `/kick `, and a `482` now reads "You need to be a channel operator in {target}." for `/topic` too; `app/e2e/kick-command.spec.ts`. Still open: kicking a nick that isn't there (`401`/`441`) shows the generic "The server refused that command."; the explicit channel, nick list, palette and user-menu entries; and the other op commands in the catalog's Moderation table (kickban, ban/unban, quiet, op/deop, halfop, voice/devoice, mode, banlist, invite). Design commands-catalog.
- F51: the composer shows the typed command's parameters (feedback #40). While the text is a known slash command plus arguments, the suggestion popup's header reads its usage, such as `/join <channels> [keys]`, with the parameter under the caret in bold, even when there is nothing to complete (a key, a reason); nick or channel candidates list below it. The engine reports the parameters and the active one with each completion (`CompletionResult.usage`), walking the arguments as the parser does. Escape or a press outside hides it until the command changes; unknown commands show none. Design 13 "Argument usage hint"; `app/e2e/command-usage-hint.spec.ts`. Open: moving the caret without typing doesn't re-highlight until the next edit.
- F52: channel op commands (Luiz). Added in 9f2f8742..38388a30: `/op`, `/deop`, `/voice` and `/devoice <nicks>` send one `SetModes` chain split at `MODES`; `/ban` and `/unban` (alias `ub`) take a nick or mask, and a nick becomes `*!*@host` from the cached host, or `nick!*@*` while it is unknown; `/unban <nick>` lifts every fetched ban matching the member; `/kickban` (alias `kb`) bans and then kicks through papo's `Client::kickban`; `/invite <nick> [channel]` confirms with "Invited {nick} to {target}."; `/mode [channel] [modes]` shows the channel's modes, asking the server when none are cached, or sends typed changes classified by `CHANMODES` and `PREFIX`. Refusals name the nick (`401`, `441`, `443`), the mode (`472`/`501`) and the channel (`482`); `/kick`, `/kickban` and the member modes refuse a nick that isn't in the channel before asking the server, because Ergo answers `482` there. Invitations of others now show in the channel. `app/e2e/op-commands.spec.ts`, `app/e2e/kick-command.spec.ts`; design commands-catalog. Open: the explicit channel argument, palette and user-menu entries, the account extban and ban-type setting, ban-list index and `*`, `/banlist`, `/quiet`, `/halfop`, user modes on your own nick, an invitation to you (buffer events 6, F1), and a partly refused mode chain reporting success.
- F54: phone message headers start with the time, then the nick: `14:05 alice` (Luiz, 2026-11-23). Done in 86a3917b. The muted time keeps the shared `formatTime` format and appears once per header; a grouped message (same sender and minute) shows none of its own. The time reserves the locale's widest time, so nicks align across headers; a bot's robot icon still follows the nick, and desktop is unchanged. Design 09 "Phone message rows"; `app/e2e/phone-layout.spec.ts`. Open: a phone row has no accessible name of its own, so a screen reader reads a header as "14:05 alice text" in DOM order and a grouped message as its text alone.
- F55: on the phone, swiping a chat row never leaves or closes it (Luiz). Done in b713e82b..98a6f131: a swipe of any length or speed stops once Read and Close or Leave are showing and settles the row open; only a tap on the button closes the DM (with Undo) or asks to leave the channel; a tap on the row or a swipe back closes the row. The 60% full-swipe close is gone. Design 15 "Phone conversation actions"; `app/e2e/close-phone.spec.ts`.
- F53: three presence states in the UI (feedback #45). Added in 07832fe4, c6c2829b, 89e70cb0: offline is a hollow ring, away a filled muted dot, online the filled online colour; a bot's robot is the online colour or muted for away and offline. Shown in sidebar and switcher rows, on the phone chat-list avatar, and as "Direct message · online" under desktop and phone DM titles; unknown shows no dot. Design 40; `app/e2e/dm-presence.spec.ts`, `app/e2e/sidebar-presence.spec.ts`. Open: the phone row's accessible name doesn't say the presence yet (the sidebar's does); online and away differ by colour only, weakest in Lounge (1.1:1 luminance) and n.e. (1.7:1).
- F56: notification rules phase 1 (N1–N7, Luiz 2026-11-30): per-network level, per-channel override, mute, app badge = what would notify, Settings → Notifications with Exceptions, desktop menu and header bell, phone swipe/sheet/picker, `/mute` `/unmute` `/notify`, stacked channel notifications. Two Ergo patches on `luizribeiro/ergo` (owner-only metadata prefixes; push reads `weblounge.org/notify`). Build order in design 41. Step 1 done: `crates/notify-rules` (types, codec, `decide`, `mentions_self`) runs every case of the fixture copied from the fork, and the `notify-rules-fixture` flake check keeps the copy equal to the one in the test Ergo's source.
  - Step 4 (test Ergo) on branch `test-ergo-fork`: `nix/ergochat.nix` builds production's Ergo (2.19.1 with the fork's nine patches, in `~/weblounge`'s order) for the local, production-profile and push e2e Ergos. All three keep `weblounge.org/` metadata private; the two with webpush also push by notify-rules (`every`), which production ships off until the client controls land. The production profile and push e2e have mandatory always-on and auto-away. The local Ergo (`nix/ergo.nix`) stays opt-in: it stands for any IRC network, including ones where nick != account, and 16 specs drive the nick changes, shared-account nicks and quits that mandatory always-on rules out; the production-shaped Ergos cover production.
  - Step 5 (relay) done: while a lease is live the relay holds up to 1000 pushes per account (was 100) and still drops the oldest on overflow; test in `crates/push-relay/src/db.rs`. Flush risks are B55.
  - Step 6 (engine rules) done on branch `engine-notify-rules`: per network the engine keeps the rules in the account's `weblounge.org/notify` key when ISUPPORT `weblounge.org/NOTIFY` is advertised (METADATA SUB, then GET; a failed read retries), else in the device's `settings/network/<label>` record. `ChangeNotify` shows a change at once and stores it one write at a time, coalescing later edits over the newest value; `RATE_LIMITED` retries after 15 s doubling to 2 min; a change past the budget, over a newer format, a DM level or a non-conversation is a typed refusal; a key reported with visibility `*` is removed and the device takes over; the engine's own PART resets the channel's exception (N8); rules kept on the device move to the server once it advertises the token and has no key (a key it has wins). Design 41 "Engine behaviour settled in step 6". `NotifyRulesChanged` and `BufferProjection.notify` carry the rules; `Reset` names the exception's conversation, not a buffer, so a closed DM's can be reset. Tests in `crates/engine/src/notify/` and `crates/engine/src/runtime/tests/notify.rs`. Open: papo's `RATE_LIMITED` has no retry-after (DL9); a PART before the rules load keeps the exception; edits waiting when the key turns out public are dropped.
  - Step 7 (engine counts) done on branch `engine-notify-counts`: rows, mention counts and notifications share `weblounge_notify_rules::mentions_self` over the nick and account (plus the plainly lowercased spelling, for rfc1459 bracket nicks); the read model evaluates `decide` per unread stub (fixture v2), so a muted channel's mentions count (N4); `BufferProjection` gains `notifying` (app icon badge and the worker's seed counts, N5), `tab_count` (the tab's red dot and "(N)": DMs and mentions outside muted conversations, levels ignored, N9; muted rows no longer turn it yellow) and `quiet` (badge kind `quiet`, plain look until step 9); `NotifiableMessageReceived` carries `chatter | mention | direct` and the page posts chatter like a mention until stacking. `/mute`, `/unmute` and `/notify <level> [conversation]` moved here from step 9. Design 41 "Engine behaviour settled in step 7". Tests in `crates/engine/src/read_model/`, `crates/engine/src/notify/mention.rs`, `crates/engine/src/runtime/tests/notify/commands.rs` and `app/e2e/notification-rules.spec.ts`. Open: whether a channel on Nothing, or DMs while the network is on Nothing, should leave the tab too; N9 read literally keeps them.
  - Step 8 (Settings → Notifications) done on branch `settings-notify`: "Notify me about" shows one segmented control per network (Every message / Mentions & DMs / Nothing, "Mentions" on the phone), named only when there are several, with "all your devices" or "this device" beside the heading from the rules' source and "On this network these apply while weblounge is open" for device rules. Exceptions lists the engine's non-default conversations (channels, then DMs) with their value and a Reset that sends `ChangeNotify` Reset; on the phone the rows sit in a grouped list and have Reset until step 10's picker. Failed, Full and NewerFormat save states and typed refusals show beside the control they came from; Saving shows nothing. The section shows wherever a network's rules load, above This device, and the phone root row reads the level unless this device's push or page switch is off, blocked or failing. The worker now broadcasts `notify_rules_changed`, which it used to drop when the engine sent it from a task. Unit tests in `app/src/features/settings/`; journeys `app/e2e/notify-settings.spec.ts` and `notify-settings-phone.spec.ts` set exceptions through `change_notify` on the page's engine port until steps 9 and 10 add the menus.
  - Step 9 (desktop controls) done on branch `desktop-notify`: a muted sidebar row takes the panel's muted colour with a crossed-out bell and a grey quiet count (a notifying mention keeps the mention badge), and a channel on its own Mentions only shows `@`; the row menu adds "Mute #name"/"Unmute #name" and a "Notify me about" group of checked choices (Default naming the network's level, which `ConversationNotify.network` now carries), DMs only Mute; the header bell (bell, `@` or crossed-out bell, "Notifications: <level>") opens the same `ContextMenu`, now built from sections with labelled groups and `menuitemradio` items; the palette gains Mute/Unmute conversation and Notification settings. Every control submits the step 7 `/mute`, `/unmute` or `/notify` to its conversation, so refusals show as the composer notice. Design 41 "Desktop controls settled in step 9". Unit tests beside the code; journey `app/e2e/notification-controls.spec.ts`. The level list and labels live in `app/src/notify/notify-levels.ts`, shared by Settings, the desktop menus and step 10's picker.
  - Step 10 (phone) done on branch `phone-notify`: a muted chat row is dimmed with a crossed-out bell and a grey quiet count (a notifying mention keeps the mention badge), and a channel on its own Mentions only shows @. The swipe reveals Read · Mute · Leave (Close for a DM), Unmute on a muted row, 66px each (198px, checked at 320, 375 and 402pt); tapping Mute or Unmute closes the row and announces it, and a swipe still never leaves or closes (F55). The long-press sheet lists Mark as read, Mute or Unmute, a channel's Notifications with its level ("Default ›") and Leave or Close, with the mockup's icons. The Notifications page is pushed over the list, the chat (from channel details) or Settings: Default (naming the network level, "from Settings"), Every message, Mentions only, Nothing, then the Mute switch and "Applies on all your devices." or "On this device."; a DM's has only the switch. On the phone, Settings → Exceptions rows open that page instead of Reset; desktop keeps Reset. A refusal or an undone save shows on the page, and as a brief notice from the swipe or sheet. `ChangeNotify`'s Mute and ConversationLevel now name the conversation, like Reset, and each buffer's notify projection carries that name, so a page for a conversation that isn't open here (a closed DM's exception, N8) offers every choice and the UI never casefolds names (`/mute`, `/unmute` and `/notify` resolve their buffer to the name). Unit tests in `app/src/shells/mobile/` and `crates/engine/src/runtime/tests/notify.rs`; journeys `app/e2e/notify-phone.spec.ts` (iPhone WebKit and Pixel 7) and `notify-settings-phone.spec.ts`. Open: the phone landscape header bell, which design 41 also places in this step.
  - Step 11 (stacking) done on branch `notify-stacking`: a channel's chatter shares one notification per conversation (tag `<label>/<buffer> chatter`), replaced as lines arrive with the `· N new messages` count, and sounds only when the chatter it replaces is gone or 5 minutes older (`QUIET_SPELL` in `notify-rules`, mirrored in `app/src/platform/push/notification-stacking.ts` and pinned by `fixtures/notify/stacking.json`); mentions and DMs keep their own per-conversation notification and always sound (`renotify`); reading closes both. The service worker tells pushed chatter from mentions with `mentions_self` in `push-payload` (wasm budget 160 → 208 KiB); the page does the same for page notifications; the iOS extension drops the sound, sets `.passive` and removes the conversation's earlier chatter. Design 41 "Stacking settled in step 11". Journeys in `app/e2e/notification-rules.spec.ts` and `app/e2e/push-notifications.spec.ts`. Open: the iOS extension's Swift is untested here (XCTest on the Mac, design 33); the iOS route record has no account, so the extension matches the nick only; the Mac shim ignores `silent`; device check V8.
- F57: timed mute (for an hour, until tomorrow). Design 41 N7.
- F58: keywords that notify like a mention. Design 41 N7.
- F59: "Messages from bots" switch; until then bots notify like anyone. Design 41 N7.
- F60: pause all notifications; the phone's Focus covers it for now. Design 41 N7.
- F61: more exceptions than one `weblounge.org/notify` value holds (330 bytes, about 30); the change is refused today. Design 41.
- F62: open a conversation (O1–O4, Luiz 2026-12-01): a `+` mode of the ⌘K omnibar listing unjoined channels and people to message, `buffer.open` (`⇧⌘K`, `⌘T` in the Mac app), and the ⌘K fallthrough. Design 42, mockup `docs/reference/open-panel.html`. Engine done on branch `open-panel-engine`: `SearchOpen` answers ranked `OpenRow`s with `pending`, `OpenSourcesChanged` tells every tab to search again, `JoinChannel` joins through the `/join` path, DMs reuse `OpenDirect`; one `LIST` per 5 minutes (`LIST *term*` after a pause on servers whose ELIST has M), one debounced `WHO nick` per paused unknown nick; the TS decoders and worker routing exist. Tests in `open_panel.rs`, `open_lookups.rs`, `paused_lookups.rs`, `runtime/tests/open_panel.rs` and the production-profile Ergo test in `crates/engine/tests/ergo.rs`. Open: the UI (design 42 "UI brief"), the phone (O4), and papo exposing `RPL_LUSERCHANNELS` so small Solanum or InspIRCd networks can browse their list.
  - UI on branch `open-panel-ui`: `+` mode of the omnibar (`open-search.ts` keeps the latest answer and searches again on `OpenSourcesChanged`; rows via `OpenRowOption`), `buffer.open` on `⇧⌘K`/`Ctrl+Shift+K` natively and on the Mac web, `Ctrl+Alt+K` on the Linux/Windows web, `⌘T` only in the Mac app (no native menu item: ⌘T reaches the page like ⌃Tab, unverified on a Mac), a palette entry that switches the omnibar in place, the ⌘K fallthrough, a live result count and `aria-busy` while a lookup is pending; joins refused by the server show as composer notices like `/join`. `app/e2e/open-panel.spec.ts` counts one `WHO` for a typed 10-character nick. Open: `⌘↵` into the right pane waits for split view (F14); matched-character highlighting is F38.
  - Fixed (v0.4.0 feedback, Luiz): typing `+` in ⌘K flashed the dialog for a frame. The buffer rows dropped synchronously while the open rows waited on the worker's first `OpenResults`, so the listbox went empty and collapsed to its padding. `BufferSwitcher` now keeps the previous rows, from any mode, while the current ones are empty and a lookup is pending. Held rows don't open on Enter or click, and Jump to's fallthrough gets the same hold. `open-search.ts` no longer holds rows itself. `open-panel.spec.ts` records DOM mutations while typing `+` and fails if the dialog or list is replaced or the list is ever empty.
- F63: sign in to the concierge through `ASWebAuthenticationSession` (Luiz's option 2, 2026-12-01), not inside the app window; option 1, native-feeling concierge pages, is the contract in design 35 "Addendum: concierge pages in the app".
#### Bugs
- B1: unreproduced older issues: Firefox offline shell, cached to live chat-list swap losing taps, the motion layer intercepting a tap, papo's empty-WHO `TargetGone` case, the origin of a `.376` MARKREAD. Memory.
- B2: Chromium phone-layout bot-icon DOM-detachment transient seen once, passed in isolation; root-cause it if it recurs on CI. `app/e2e/phone-layout.spec.ts`.
- B3: `pagehide`/`freeze` listeners set the engine hidden without flipping the foreground signal; a resume could drain while it reads true. `app/src/App.tsx:948`.
- B4: page notifications known limits: push and page can both notify while push re-registers; `registration === undefined` stays pending if the engine never emits `push_state_changed`; the two-tab election is only unit-tested. Design 23 addendum.
- B5: stale-buffer and push follow-ups: clear `pushed_history_pending` when the last provisional record disappears (`crates/engine/src/state.rs:226`); stored push records are never pruned, so each cold start refetches Latest per buffer; a push refresh skips marker fetch if the DM opens mid-refresh (`runtime.rs:578`); no unit test for requeue in `restart_inflight_history`. Waits on a device test.
- B6: iOS push lease not released on lock (needs an SSH device test); the lease still has its own lifecycle wiring and moves to the shared foreground signal in the push migration step. Known limits.
- B7: WebKit bug 268797: a notification tap can leave the iOS Home Screen app on the chat list; we deliberately do not guess. Known limits.
- B8: slow launch with many buffers: history replies trail papo's post-JOIN burst by ~1.5s; a no-cache launch sends 48 commands, 17 history commands exceed the budget by one; the 30-day TARGETS window can omit older DMs. Waits on papo. Known limits.
- B9: the engine keeps its own "MONITOR offline" memory because papo keeps a held-direct-handle peer in monitor_online; `presence()` in newer papo replaces it; away for MONITOR-only peers needs extended-monitor. Waits on papo.
- B10: Chromium appears to apply a tagged persistent notification's `close()` asynchronously to whatever notification holds that tag (close-then-show of one tag lost the new one in 6 of 1600 tries locally). So closing a read conversation's notification (page `closeReadConversationNotifications` or worker `tidyReadNotifications`) could drop a new unread push for that tag shown just after the close was issued. Unconfirmed in the app; a fix would serialize closes and shows per tag in the worker. `app/e2e/push-notifications.spec.ts` `replaceWithConversationNotification`.
- B11: after a reconnect every DM's peer handle stays pending until the peer is seen again (a line, a MONITOR online, or an own message), which may be behind the wrong desktop presence dots Luiz reported; deleting in a DM that cannot be resolved still does nothing, and reacting or messaging a peer who is offline fails, because papo's guarded direct needs the peer's current identity. `crates/engine/src/state.rs` `action_target`.
  Presence (2026-11-17): DM dots of peers who share a channel follow the post-join WHO flags, and every shown DM's peer goes into one `MONITOR` batch after launch reconciliation (Luiz's decision, design 05), so an unshared online peer shows online without opening its DM (`presence-away-state.spec.ts`). Still open: a `MONITOR`-only peer reads online while always-on away, because nothing reports its initial away state (papo decision 14). Pending handles still resolve only when used.
- B12: push registration that fails without a relay or engine error is still silent: an iPhone app whose APNs token never arrives (`push_target` stays null) shows push as on, and turning push off while the relay is unreachable leaves the relay device in place (the home `UNREGISTER` still stops pushes). Relay 501/4xx/unreachable, engine failures and a rejected Web Push `subscribe()` now show "Couldn't turn on notifications" with Retry (design 36), which covers the 2026-11-16 iOS case. Needs a device check of the iOS app against the real relay.
- B13: macOS app: Settings dialog header under the traffic lights at small window sizes (feedback #1). Fixed in 07695188; the image viewer's controls had the same problem at every size, fixed in 18900f4a.
- B55: the relay's held-push drain loop (`deliver_held_pushes`, `crates/push-relay/src/api.rs`) is one serial loop for every account. (a) Fixed on branch `relay-drain-backoff` by the commit "Back off per route when a push service refuses a held push", on top of "Carry a push service's Retry-After in its refusal". A 429 or other retryable failure from a push service stalled the loop for every account: it slept 1 s and retried the same oldest row until that push's TTL ran out (7 days for Ergo). Now only that route waits, for the push service's `Retry-After` (at least 1 s) or else 1 s doubling up to 5 min, while other routes keep draining (an unreachable push service backs off the same way); 404/410 still retires the device, success clears the wait, and a row past its TTL is still dropped. The wait is kept in memory, not SQLite: a restart costs each throttled route one early retry, which backs it off again, while persisting it would add a write per refusal to a drain that is already disk-bound (b). Tests in `crates/push-relay/tests/relay_api.rs` and `crates/push-relay/src/route_backoff.rs`. (a) was a prerequisite for turning on notify-rules in production (design 41 SV8), since every message notifying and the 1000-push cap (F56 step 5) make big flushes common. (b) The drain is serial and disk-bound: about 33 ms per row on this host before upstream time, because each step commits on a fresh SQLite connection, and it takes the oldest row across all accounts, so one account's 1000-push flush delays everyone else's held pushes by over 30 s. Measured with a fake sender in a release build.
- B56: three production-profile Playwright specs fail against `nix run .#ergo-weblounge`, with opt-out and mandatory always-on alike, so they predate F56 step 4: `production-action.spec.ts` (the own `/me` row never appears), `production-multiline.spec.ts` (the own multiline row with blank lines never appears) and `mobile-opening-scroll.spec.ts` (a TLS handshake error, then a timeout). Running them at all takes a manual app server: Playwright's built-in server always applies the e2e CSP, whose `connect-src` admits only the beta socket, so the app can't reach `wss://127.0.0.1:8068`. CI never runs them: they skip unless `WEBLOUNGE_E2E_PRODUCTION_ERGO=1`, which no flake check or workflow sets.
- B57: a DM link (`/<network>/@nick`) loaded before the engine knows that DM falls back to the last viewed conversation and stays there when the DM arrives moments later (from the server's history after connecting): `initialDestination` waits for an unknown channel but not an unknown DM. Seen once in CI as `reactions-phone.spec.ts` "reacts from the sheet in a DM after a reconnect", which reloaded straight after the peer's message; the spec now waits for the DM's row first. Reproduced on main: load a DM link, then have the peer write.
- B58: one WebKit start failure in the server's webchat VM check (weblounge run 46628241718, beta client a782838a, the first run with production `notify-rules` on): `[weblounge startup] ... the chat engine did not respond in time`. Investigated 2026-12-01 on branch `notify-start-fix`; not shown to depend on NOTIFY, so nothing in the engine changed. In that run the signed-out visit connected (Ergo 11:05:02) and showed `#lounge`; the next visit, in the same browser context after `about:blank`, never reached Ergo, because its startup handshake (`hello`, a diagnostic and `prepare_hosted`, under the 10 s deadline) got no answer; the third visit, in a fresh context, connected at 11:05:36. That handshake runs before any IRC and no notify code. Real-Ergo evidence: the engine subscribes, reads, writes and rereads the owner-only key against the token-advertising production profile (`production_profile_keeps_notify_rules_on_the_server`, now in the `ergo-integration` check through a native WebSocket listener on 8070), and starts never stalled in about 1,300 WebKit and 500 Chromium visits with the token (310 and 310 of them hosted): debug connections against `nix run .#ergo-weblounge` (proxy it by setting `WEBLOUNGE_E2E_IRC_TARGET=ws://127.0.0.1:8069`; the proxy keeps the allowed Origin, so no TLS or CSP work is needed), leaving and returning and reattaching to a SharedWorker kept up by a second tab, and hosted sign-ins in the push E2E VMs leaving at commit, heading and online. Open: what held the second visit's start; suspects are a WebKit SharedWorker teardown race or an IndexedDB open blocked by the departing worker. Likely user-facing fix: each failed start is final, since the page gives up after the 10 s deadline with no retry and shows the start failure; retrying the start handshake, or recovering it on a replacement worker as a failed worker already does after the handshake, would turn a rare held start into a short delay.
- B19: undo of a closed DM opens it even when it was closed from the chat list (feedback #11). Fixed in ef2c83be.
- B27: DM opened after a push shows only the pushed message (feedback #22). Fixed in 8515f001 and d1b01681: a relaunch catch-up page left a restored DM with no older edge, and a live line seeding a new DM buffer was never reported to the transcript, so neither paged older. `app/e2e/dm-history-after-push.spec.ts`. Still open: a catch-up that is restarted or fails, or returns an empty page, still leaves a window with no older edge; a live-seeded DM opened while offline gets its history state only after reconnecting.
- B28: launch catch-up started at another device's read mark, skipping messages (feedback #23). Fixed in 4980a221; 0b5b51d8 also lets an older page fill a transcript gap that ends at the window's oldest line. `app/e2e/catchup-read-elsewhere.spec.ts`.
- B20: "Messages may be missing" gap not backfilled until reload (feedback #14). Fixed in ba6b42c5 and 04cd691c: only an older page scrolled past a gap could clear it, so a gap between two loaded stretches stayed. Each catch-up page now fetches one page into the newest gap, a gap row that comes into view asks for the next, and a failed fill retries after the next catch-up. `app/e2e/transcript-gaps.spec.ts` (capped, failed and empty catch-ups, and a gap longer than two pages). The journeys go offline by closing the socket (87106ee8), so none waits on the 4s liveness probe. Same-millisecond order: B31.
- B31: lines sharing a server millisecond sort by arrival, not server order, when they reach the transcript by different paths (live, catch-up, older page, gap backfill). `OrderKey` is `(server ms, received ms, sequence)` and design 26 §3 says same-millisecond ties keep arrival order, so a line a later page adds sorts after every line already loaded in its millisecond. Bot bursts and pastes share a millisecond. Repro: in `transcript-gaps.spec.ts`'s capped journey, 102 lines from 20 bots sent back to back on local Ergo; after the gap fills, `missing … 1` sometimes renders below `retained … 2` and `… 3` (same millisecond). Fix needs a design 26 decision: a per-millisecond position kept consistent across paths (a page anchors its new lines to the loaded lines it repeats, re-sequencing the tied run), then order checks in the gap journeys. Luiz, 2026-11-17: server order is the goal, deferred until the B20, B28 and B33 fixes have soaked on beta for a few days, then done as its own design 26 change; it moves up if pastes read out of order in practice.
- B14: couldn't message ChanServ from the beta client (feedback #2). Fixed in 48b025ef and 05c25b62. Ergo answers a labelled `PRIVMSG` to a service inside its labeled-response batch, and papo drops every event from a sent message's batch, so the reply never showed; on Ergo (`SAFERATE`) with echo-message, `/msg`, `/query` and lines typed in a service's conversation now go out unlabelled through `send_raw`. Still open: `/me` and `/notice` to a service take the guarded path, and papo should emit other parties' lines from a sent message's labelled batch (question for papo).
- B14: couldn't message ChanServ from the beta client (feedback #2). Fixed in 48b025ef and 05c25b62 (main e773ca3d, b4689b66); reopened because `/msg chanserv` in lower case still failed: papo matches the WHO reply nick exactly and Ergo replies `ChanServ`, so the engine now spells service nicks as Ergo does (98e76c0a). Papo question: compare WHO nicks with the casemapping. Ergo answers a labelled `PRIVMSG` to a service inside its labeled-response batch, and papo drops every event from a sent message's batch, so the reply never showed; on Ergo (`SAFERATE`) with echo-message, `/msg`, `/query` and lines typed in a service's conversation now go out unlabelled through `send_raw`. Still open: `/me` and `/notice` to a service take the guarded path, and papo should emit other parties' lines from a sent message's labelled batch (question for papo).
- B16: topic card shown on first visit instead of only after joining (feedback #8). Fixed in 238bc2d0.
- B26: queued messages shown out of order until sent (feedback #21). Fixed in 1ca1a5d7. Sends flush one at a time, and the first to confirm took its server time, later than the still-pending sends' local times, so it sorted below them; pending rows now move to just after a confirmed own row. Local-Ergo journeys in `e2e/connection-resilience.spec.ts` (e9f27617).
- B15: row menu vs other rows' hover toolbars; reaction-bar menu not following scroll (feedback #5; also feedback #6, several hover toolbars at once, and #15, picker bars left behind after an outside click). Fixed in e2fe87af, 51aa2f02 and de7af009: one list-level owner shows at most one row toolbar, and menus and the picker follow their anchor on scroll and close once it leaves view. `app/e2e/row-toolbar.spec.ts`.
- B17: header logo chair as a cutout for contrast during the connecting shimmer (feedback #9). Fixed in 6266f23c.
- B24: a DM peer's bot icon appears only after opening its DM (feedback #19). Fixed in 439b6243. The chat-list snapshot keeps each DM peer's last known bot flag as a hint that a channel `WHO`, `WHOIS` or `bot` tag overrides; papo has no cheap way to learn a `MONITOR`-only peer's flags, so a new bot that shares no channel still shows its robot only after its first line or opened DM (papo decision 14).
- B25: presence shown as online while connecting (feedback #20). Fixed in d1c946c0. A DM peer shows a dot only once its away state is reported (channel `WHO`, `RPL_AWAY`, `away-notify`) or it sends a line; a `MONITOR`-only peer now shows no dot after a launch until then (papo decision 14), which replaces B11's "unshared online peer shows online" result. Still open: the member list still groups members whose away state is unknown under Online.
- B30: docked members list narrows the composer (feedback #25). Fixed in c5d51d6a. The inline column now ends at the composer's top and the composer spans the pane (design 34 decision 14); `app/e2e/member-pane.spec.ts`.
- B29: composer suggestion popup stuck open over an empty composer (feedback #24). Fixed in 56d20df7 and 41a1b756: clearing the composer after a send left the completion caret behind, so a `/msg` argument suggestion stayed open; the caret now moves with every text change, and a press outside the composer closes the popup. `app/e2e/composer-suggestion-dismiss.spec.ts`.
- B39: composer suggestion popup stays open over an empty composer after deleting a nick in a DM (feedback #37). Fixed in 69bddd46: the engine answers a request with no trigger in its text without a completion result, and the app kept the previous one; Tab in an empty composer leaves a result for "" that lists every nick, so after the tab cycle inserted "nick: ", deleting it (or typing a plain nick prefix) matched that stale result again. An unanswered request now clears the completion. Same in channels and DMs, for Backspace, select-all delete and cut; 39857d78 keeps the phone read dwell from re-arming when the completion clears. `app/e2e/composer-suggestion-delete.spec.ts`.
- B40: composer suggestion menu opens for no reason, e.g. after typing "im " (feedback #33, #24). Fixed in dd7830a5: the engine's command-argument completion took the first word minus its first character as the command without checking for a slash, so "im " read as `/m ` (the /msg alias) and listed nicks with the /msg usage; "ij " did the same for /join. Arguments now complete only after a typed `/`. Autocorrect turning "im" into "I'm" (an `insertReplacementText` input) never matched an alias. `app/e2e/composer-suggestion-plain-words.spec.ts`.
- B22: composer height vs font line height (feedback #16). Fixed in 55e9f66d and 36e230e3: the field used the font's `normal` line height inside a fixed 40px box, so text sat above centre (most in monospace themes), lines grew by the font's own step and the cap was 7em, not whole lines; autosizing also dropped the 2px of borders, so the first added line grew 18px. The field now uses a line-height token (20px desktop, 22px phone), and its single-line height, Send height and 5-row cap derive from it plus padding and border tokens. `app/e2e/composer-line-height.spec.ts` covers every theme on desktop and phone in Chromium, Firefox and WebKit.
- B32: ChanServ/service messages marked as unverified (feedback #26). Fixed in 3cf5b306. The "?" after the nick and the red left bar are one warning, `unverified_sender`: Ergo's services hold no account (their lines carry no `account` tag and `WHO` reports account `0`), so papo pins them by continuity only, which is never verified; papo is right, and on Ergo (`SAFERATE`) the reserved service nicks are the proof instead. Still open: Ergo's blank HELP lines (`NOTICE` with empty text) show as rows with only the nick; collapsing them to a spacer needs a design call.
- B34: long-press on a phone chat-list row shifts it (feedback #29). Fixed in 5d36ccbd: the action sheet's lifted copy of the row sat 8px in from each edge with rounded corners; it now covers the pressed row's own rect.
- B38: a line sharing a millisecond with a page boundary is silently skipped (CI history-integrity). Fixed in a205eb6e: Ergo stores a line only after fanning it out and pages its in-memory history by stored order, so concurrent lines sit out of stamp order; a line stamped just past a capped catch-up page's oldest line can be stored before it, and the gap fill's `BEFORE edge+1ms` never reached it. The fill now reaches 10ms past the edge (merging repeats by msgid); e574456a does the same for the design 39 oracle, whose `BEFORE msgid=` paging skipped same-millisecond lines (most of these failures). Repro: 5/40 failing before, 0/80 after. Open, for Luiz: older pages still bound by `BEFORE msgid=`, kept because a test pages through >1000 lines sharing one timestamp, so on Ergo without persistent history a scroll-back page can still skip same-millisecond lines at its edge (production uses MySQL history, which sorts by time). Needs a design 26 decision: timestamp overlap with a msgid fallback.
- B23: nick mentions sometimes not highlighted (feedback #18). Fixed in 0cc82679 (with a04842f0 and 119d0696): the UI coloured a word as a nick only when that nick had authored a loaded message, so "sheki: are you still alive?" stayed plain text for a member who had not spoken. The engine now attaches each message's mentions from every nick the buffer knows (current and former members, timeline authors and join/part nicks, the DM peer, the user), so mentions stay coloured after the person leaves (design 08). `app/e2e/nick-mentions.spec.ts`.
- B41: Enter and Send did nothing until a reload (feedback #38). Fixed in 12b2f0e6: a send is a request to the engine worker settled only by its reply, and the page probed the worker only when it became visible again, so a worker the browser killed while the page stayed visible (no error event fires) left every send pending forever: the text stayed in the composer with no notice. Every request from a visible page now starts the 5s heartbeat (design 03's bounded request wait), so a dead worker is rebuilt and the send fails with "Something went wrong. Try again.", keeping the text; Enter then sends. b23fb324 also fails a request whose handling threw in the worker (it got an anonymous `fatal` nobody handled). Repro: `fails a send to a silently killed worker, then sends after recovery` in `app/e2e/connection-resilience.spec.ts`, failing before, 6/6 after. The reporter's exact trigger is unknown (no details yet). After a wasm panic the SharedWorker used to stay alive but broken, and recovery reattached to it, so every send showed the notice until a reload; it now closes itself on a `WebAssembly.RuntimeError`, so the next send after the notice goes through (`recovers a send without a reload after the shared engine traps`, Chromium and WebKit, driven by an e2e-only trap hook absent from production builds). The heartbeat also armed its timeout after posting the ping, so a worker answering synchronously was restarted 5s later; it now arms first. Open: (b) the page ignores `fatal` messages, so a trapped send still waits out the 5s heartbeat before failing. (c) a worker busy for over 5s on one request would now be restarted mid-request, and a send it already sent could be retried twice; no such request is known.
- B42: iPhone home-screen app badge of 1 that won't go away (feedback #41). (b) fixed in 4162a645; (a) and (c) open, and which of the three Luiz's phone hit is unconfirmed. The page sets the icon badge from engine counts on every buffer change and every return to the foreground (`syncAppPushState`, App.tsx), clearing at 0 with no change or transition check; the worker sets it after each visible push from its own per-conversation ledger (`recordShownNotification`). Three mechanisms left a 1 with nothing unread on screen: (a) held pushes for lines already read on the phone: the relay holds pushes while the foreground lease lives and only a renewal (every 30s) discards them, so a line that arrives in the last 30s before leaving the app is delivered after the release or lease expiry; the worker counts it (it never takes engine marks as cleanup authority, design 23, and normal-urgency `MARKREAD` never reaches Apple) and shows a notification for a line already read, and the suspended page can't correct it until the next foreground. (b) fixed: a channel restored from the chat-list snapshot that the account no longer joins turns `available: false` and vanishes from the sidebar, switcher and phone list, but kept its snapshot mention, so the icon badge, tab title count and favicon still counted it until a relaunch. The engine projection is the one source: an unavailable conversation now projects 0 unread and 0 mentions (`badge_counts`), and any availability change re-derives them from the untouched read facts, so a rejoin brings them back. `vanished_cached_channel_hides_its_counts_until_rejoined` (engine) and "drops a vanished cached channel's mention from the tab count" in `app/e2e/stale-snapshot.spec.ts` (Chromium and iPhone WebKit; title stuck at "(1) weblounge" before the fix). (c) `syncAppBadge` awaits the IndexedDB count write before touching the badge, so a write that times out (the 5s page deadline; iPhone IndexedDB stalls are in design 23) skips the clear. Deciding evidence from the iPhone: right after leaving the app, is the badge already 1 (b or c) or does it appear seconds to a minute later, with a notification for a line already read (a)? `/debug push` → Copy push log shows each delivery's kind, time and page visibility; a hidden-page delivery of an already-read line just after leaving confirms (a). If it is 1 straight after leaving with nothing unread in the chat list on a build with 4162a645, it is (c).
- B43: tapping "Search emoji" in the phone message sheet pushes the sheet's header and search field off the top of the screen above the iPhone keyboard (feedback #42). Fixed in 002edfb8: the sheet wasn't a keyboard surface, so the shell shrank to the visible area and the sheet, taller than that, stayed anchored to its bottom; it now owns the keyboard like the members drawer, sits on `--wl-keyboard-inset`, drops the home-indicator padding and caps its height so the emoji grid shrinks. `app/e2e/reactions-phone.spec.ts` (simulated keyboard from `e2e/visual-viewport.ts`). Pending a device check on the iPhone PWA.
- B46: iris always looked away or offline in Luiz's DMs, with no shared channel (feedback #45). Partly fixed in be53ca52. The engine already watched every shown DM peer with `MONITOR` (papo 40c6722's `client.monitor()` and the direct handle's lease; Ergo has MONITOR and extended-monitor), but a `731` and a `730` with no reported away state both became "no presence", which the UI drew like away. Now `731` is offline, and an unreported `730` is away where extended-monitor and away-notify will report changes (Luiz's rule), online otherwise; a line the peer sends us counts as online. No WHO on DM open. Open (Luiz): Ergo 2.19 never sends the initial away state with `730`, so a present, quiet peer sharing no channel (iris) still shows away until it toggles away or messages us; one `WHO nick` per newly watched peer, kept current by extended-monitor, would fix it. Design 40; `direct_peer.rs` tests, `app/e2e/presence-away-state.spec.ts`.
- B45: DMs from iris showed in a "#luiz" channel on the iPhone PWA and were gone after a restart (feedback #44). Fixed in 9889e12b and e1f49ccb. A push counted as a DM only when its target equalled the nick stored with the push route, and nothing refreshes that nick after a nick change (the page's route record keeps it on the fast ensure path, and the iOS extension keeps it from key creation). With a stale nick, a DM to `luiz` became a notification "iris in luiz" whose route `/weblounge.org/luiz` the page opens as `#luiz`, and the restored push made a Channel buffer "luiz" that the next launch dropped. Both the push formatter and the engine's push restore now decide by channel prefix (papo's ISUPPORT rules, IRC defaults for pushes), so a non-channel target is a DM from the sender. Pre-fix repro: "files a pushed DM under its sender when the route kept an older nick" in `app/e2e/push-notifications.spec.ts` (notification was "… in me…"); unit tests in `format_tests.rs` and `state.rs`. Ruled out, pinned in 100fa7ad (`runtime/tests/direct_routing.rs`): live PRIVMSG, bot-tagged, NOTICE, ACTION, reactions and typing to our nick, our echo to a peer, a self-DM and a DM after our own nick change all open the peer's DM. Open: which stale nick Luiz's phone route holds is unconfirmed (`/debug push` shows the route). A pushed copy of our own line from another client (sender = us) would open a DM with ourselves; Ergo isn't known to push those. A restored STATUSMSG push (`@#chan`) keeps the prefixed name as its channel key, as before.
- B47: the network's server buffer ("weblounge") was empty on beta and web, where gamja showed the connect lines and the MOTD (feedback, pgray). Fixed in 7437a646 (Connected line) and 5cfd3b41 (MOTD routing), with the card in d0895d05, 8cace9c8 and 88420fc7: design 26 batch 9 had never been built, so the engine made no line for papo's `Connected` and dropped `Event::Motd` in `process_papo_event`'s catch-all, on every load, tab, reload and reconnect alike. Each connection now adds "Connected to {endpoint host} over TLS" (or "without TLS") and then, when the server sends one, a "Message of the day" card folded to four monospace lines with "Show all N lines" (design 26 §6). papo reports the MOTD first, so the engine holds it until the connection line is written. Before: `server-buffer.spec.ts` failed 8 of 8 on Chromium and iPhone WebKit; after: 8 of 8 pass. Like every engine-local line they live in memory only: a relaunch shows the new connection's, a second tab sees the shared engine's, and each reconnect adds another pair within the system-item budget. They take receipt time, as the topic card and local notices do; §5's server-time anchors remain with F1. The flake's Ergo now has a six-line MOTD. Tests: `runtime/tests/server_buffer.rs`, `MotdCard.test.tsx`, `item-size-estimate.test.ts`, `app/e2e/server-buffer.spec.ts` (Chromium and iPhone WebKit). Luiz decided on 2026-11-23 to do what other IRC clients do (gamja, The Lounge, Halloy, Kiwi, WeeChat, irssi, HexChat): the connection line comes first, then the MOTD, and every reconnect shows both again, with no setting.
- B44: emoji search missed obvious emoji, e.g. "fire" never found 🔥 (feedback #43). Fixed in 97c2e52c: search skipped the Frequent row assuming its emoji repeat in their own categories, but none of its eight (👍 ❤️ 😂 🎉 👀 ✅ 🙏 🔥) did, so "fire", "thumbs" and "eyes" found nothing useful; the catalogue also held only ~200 emoji with one or two hand-written words each. c8468d88 (with 28399226, 67ffa4f2, f3c3a996, d9f448ef) searches all 1,898 Unicode 15.1 emoji by CLDR 49 names and keywords in English and Portuguese (Unicode License V3, `app/src/assets/emoji-annotations-LICENSE.txt`), ranked exact name, name prefix, keyword, substring, plus a hand-curated alias list for slang CLDR lacks or ranks low (ty, lgtm, heart, lol, lit, yay, done); the data is a 72 KB gzipped lazy chunk loaded when the picker opens. Design 25 "Emoji search"; `app/e2e/reactions.spec.ts`, `app/e2e/reactions-phone.spec.ts`.
- B48: the phone chat list's scroll indicator was hidden on the iPhone PWA and only showed while overscrolling past the top or bottom. Fixed in 443f9283. No chrome covered it (the header, search and filters sit above the scroller in the flex column, and nothing overlaps its box); the rows did. The list wasn't a stacking context, so each row (a `position: relative` wrapper around a 2D-transformed button) painted into the shell screen's stacking context outside the scroller, and WebKit composites such a layer on its own so it can follow the scroll (RenderLayerCompositor `OverflowScrollPositioning`). On iOS those layers sit above the scroller's UIScrollView and its native indicator, which is why overscroll, pulling the rows away, revealed it. The 2026-11-15 `translateX` fix removed only the 3D-transform layers, and its Chromium layer-tree test can't see WebKit's reason. The list now has `isolation: isolate`, so rows paint inside the scroller; nothing looks different. `scrollIndicatorTrackCovers` (`app/e2e/scroll-indicator-track.ts`) samples the track along the scroller's right edge and reports anything overlapping it or painting in a stacking context outside the scroller (Linux WebKit draws no iOS indicator and exposes no layer tree); "keeps the scroll indicator's track clear over a long chat list" in `app/e2e/mobile-chat-list.spec.ts` failed on every row before the fix in Chromium and iPhone WebKit. The transcript had the same cause (virtual rows are `position: absolute` with a transform inside `[data-message-list]`), hiding the indicator behind highlight, selection and chip backgrounds; e16ac713 isolates the message list too, pinned by "keeps the scroll indicator's track clear over a phone transcript" in `app/e2e/phone-layout.spec.ts` (iPhone WebKit and Android Chromium). d2e6e9f1 fixed the chat list test's 2-in-40 Chromium flake: the 11 new chats' row shifts counted in the layout-shift audit (0.38 and 0.44) whenever they landed after the post-navigation input window, so the setup now resets the metric once the rows are in (400 of 400 runs since). Members drawer: clear. Phone Settings: Appearance's segmented choices and theme cards would escape the same way, but no settings page overflows at 375×667 or larger. Pending a device check on the iPhone PWA.
- B51: inline images seemed to load again after switching tabs and while scrolling (feedback #54). Fixed in a69baedf. Within one page nothing reloaded: switching conversations and scrolling a row out and back in (Chromium and WebKit, a 4032×3024 image) remounted the slot already `loaded`, at full opacity, decoded, with no new request, and hiding the page remounted nothing. A fresh document did: after a reload, a discarded tab's return or a PWA relaunch, the module-level size map was empty, so every image mounted `loading` at the 4:3 placeholder (320px) with opacity 0, then widened and faded in over 200ms even when the browser served it from cache, and each one scrolled into view did it again. The remembered natural sizes now persist in localStorage (at most 500 URLs, least recently shown dropped first), so a seen image mounts loaded at its final size. Not the cause: the service worker (it ignores cross-origin requests) and src churn (the URL is used as is). `app/e2e/inline-image-remount.spec.ts` (Chromium; the new-page case failed before with opacity 0, `loading`, 320px), `inline-image-sizes.test.ts`. Server side (SV7): files.weblounge.org serves uploads with no `Cache-Control` or `Expires`, only nginx's ETag and Last-Modified, so browsers cache them heuristically and revalidate once that lapses.
- B53: the ⌘1–9 jump hints stayed on after holding Command, pressing Tab until the macOS app switcher came back to weblounge, and releasing Command (feedback #57, Luiz, Mac app). Fixed in c5b59b25. The hold already cleared on window blur and on a hidden page, but cycling the switcher back to the frontmost app never deactivates it, so no blur fires, and the system switcher swallows both the Tab and the Command keyup: the page saw only Command going down. Any later keydown already resynced the hold; a pointer move, press or wheel now does too, releasing it when the event's modifier flags no longer match the jump chord (Command on the Mac app, the web chords elsewhere; a pointer event never starts a hold). The Mac app runs the same `createModifierHold` in its web view. `modifier-hold.test.ts`; "the Mac app hides the hints after Command-Tab swallows the release" in `app/e2e/sidebar-jump.spec.ts` (failed before the fix). Open: with no input at all after returning, the hints stay until the next key or pointer event, since the page can't read modifier state without one. Pending a check on the Mac that hints stay while Command is held with the pointer idle.
- B54: a gap left by a catch-up cut off mid-page never filled (CI flake in `transcript-gaps.spec.ts` "fills the gap a failed catch-up leaves once it reconnects", 13 of 14 and then 20 of 20 local runs failed). Fixed in f685dccd. Ergo wrote the catch-up reply in two writes, and the socket closed between them (the forwarder's hold matched only the second). papo-core's `Batches::reset` hands a still-open batch over as a `HistoryReason::Replay` page. `process_history` took that one-item page for the in-flight refresh, finished it as capped, recorded the gap on the wrong side and settled the target sync, so the cursor moved past the lines it never got. The next connection's `CHATHISTORY TARGETS` then started after the outage, the channel was never caught up again, and the gap row, mounted while offline, had its fill request dropped. Only a `Requested` page now finishes a load; replay pages still insert their items. Engine test `a_catch_up_cut_off_mid_page_is_caught_up_again_on_the_next_connection`; the spec passed 40 of 40 runs afterwards. Follow-ups, each pinned by a test that failed before it: a replayed chat line no longer moves the buffer's newest cursor (f0ca2dc8, `a_catch_up_cut_off_after_one_of_several_same_millisecond_lines_fetches_the_rest`), since Ergo stamps lines sent together with one millisecond and the next targets reply then made the channel look caught up; and a replay page no longer settles a lagged span (7d2b645a, `a_lag_resync_cut_off_mid_page_still_records_the_lagged_span`), which dropped the span when the cut-off line predated it, so the failed resync left no gap.
- B50: the desktop sidebar rows looked more padded on the right than on the left (feedback #53). Fixed in 2c03db1f. Measured in the built app (Chromium and WebKit, same numbers): the row highlight's outer insets were equal (6px nav padding each side), and no scrollbar gutter was reserved (no `scrollbar-gutter`, and the nav's offsetWidth equals its clientWidth); the asymmetry was inside the row. The leading column (`#`, network tile, presence) is centred 8px inset + 12px prefix / 2 = 14px from the row's left end, but the trailing slot (network dot, unread badge, ×) sat behind a 4px end inset, so its centre was 4 + 28 / 2 = 18px from the right end. Small marks showed it most: the tile is 7px from the left, the network dot was 14px from the right (exactly what Luiz's screenshot shows). `--wl-sidebar-row-end-inset` now derives from the leading column (0px today), so both centre lines are 14px in; the close button keeps 3px around it on every side. The prototype pads rows evenly (`padding: 6px 10px`), so this matches it. `expectSidebarColumnsCentredAtEachDensity` (`app/e2e/sidebar-geometry.ts`) now also asserts the two centre lines are equally far from their row's ends at each density; "centres every leading and trailing mark on mirrored column centre lines" in `app/e2e/sidebar-presence.spec.ts` failed by 4px before the fix.
- B52: the bot's robot (and the presence dot) sat lower than the text beside it, in the DM title and in transcript rows (feedback #56, Luiz). Fixed in 9b9d9ca1, e5bf3aa1 and 43697665. Two causes added up. The robot's head sat 2 of 24 units below its box's centre with the antenna above, so a box centred on the text still read 1.3px low; the artwork now centres the head. And the marks were centred on their row rather than on their text: the title's 16px robot made its row taller than the 12px status pinned to the row's top (0.5–1px low), and the transcript's nick column is taller than the clickable nick, whose line height is `normal` (2px low in Chromium, 1.5px in WebKit, desktop). `primitives.textMark` gives `BotIcon` and the presence dot an empty line in the surrounding font, so they carry that text's baseline, and both rows now align by baseline. Box centre minus the text's glyph-box centre, before → after (Chromium and WebKit, Lounge, Monokai, Terminal, n.e., desktop and phone): title 0.5–1.0 → 0; desktop DM row up to 2.0 → 0–0.25; channel and phone rows were 0 and stay 0. `app/e2e/bot-icon-alignment.spec.ts` (Chromium and WebKit, desktop and phone) fails before on desktop and passes after; `BotIcon.test.tsx` pins the centred head. Open: the sidebar's leading robot is still about 1.1px (Inter, Hack) to 1.8px (IBM Plex Mono) low by box, less 1.3px from the artwork; left alone while B50 reworks that row. Pending Luiz's check on the Mac.
- B37: panels flicker in and out while narrowing the window (feedback #32). Fixed in 78e3c69d: the member list docked whenever its pane fit `232 + 480`, so when the sidebar auto-collapsed (760px) and gave its width back, the list docked again. Members now dock only while the sidebar can be inline, and the sidebar breakpoint derives from the same widths (cbac32b2): sidebar inline at `224 + 480 = 704px`, members docked beside it at `224 + 232 + 480 = 936px` (designs 34, 09); `app/e2e/panel-collapse.spec.ts`.
- B33: a line someone sent while this device was offline never showed in a conversation this device had also queued lines for. Fixed on `history-integrity-r2`: `CHATHISTORY TARGETS` lists a conversation only when its newest line falls inside the window, and the queued `PRIVMSG`s went out right after reconnecting with server times past the window's end, which hid the conversation from the catch-up. The window now reaches a day past the query time (`TARGETS_LATE_ACTIVITY`); the cursor still advances only to the query time. `app/e2e/history-integrity.spec.ts` "own lines queued while offline".
- B36: low-contrast text selection colour (feedback #31). Fixed in 175a2b1f, with the tokens from 95c6514b: selected text uses its own `textSelection` pair from each theme's palette (at least 7:1, design 08) instead of the quiet row selection colours, and so do the nick and time of a multi-row selection. `app/e2e/message-copy.spec.ts`.
- B35: header topic shows a text cursor on desktop (feedback #30). Fixed in a7806db5; the topic card text is now selectable too (9316205e).

#### Test flakes
- T1: `spacing-audit.spec.ts:133` opens at the top of the transcript instead of the live edge (2 in ~80 main runs); under 10x CPU throttle three later steps also fail. Failures attach `transcript-geometry`; hypothesis: TanStack drops the in-flight `scrollToEnd` and MessageList never re-issues it.
- T2: the Firefox badge test in `stale-snapshot.spec.ts` fails locally in isolation (once timed out waiting for network online); never failed in CI. Decide whether to drop it from the flaky list.
- T3: `mobile-page-zoom.spec.ts:43` `[webkit-mobile-inputs]` failed once in CI, the "Search chats" searchbox never appeared; not reproduced.
- T4: `production-older-history.spec.ts` showed a stale unread precondition (`data-unread="0"`) once locally; not reproduced.
- T5: `connection-resilience.spec.ts:359` `[resilience-mobile-webkit]` fails locally, passes in CI; the dev-server harness has two wire/history failures; the spec's own wire scan is not on the `sentWireLines` helper.
- T6: `mobile-push-motion` "released swipe did not transition" failed once in CI; `webkit-close-phone` times out locally at the default timeout.
- T7: `stale-snapshot.spec.ts` around line 420 sends `bot.privmsgConfirmed(...)` right after closing the app, without waiting for detach (the close-before-detach race fixed elsewhere in that spec).
- T8: committed screenshots (composer-completion) are stale for the 224px sidebar and need regenerating on a quiet host; parallel agents clash on Ergo/forwarder/preview ports (6667, 8067, 8066, 8091, 4173) and orphaned vite preview processes block runs.
- T9: e2e stability under load: native-feel idle, transcript-gaps, composer-anchor:38 and desktop-shell:87 still fail in heavy local runs; fix causes, never ease rules. `docs/design/e2e-isolation.md`, memory.
- T10: `push-full-chain.spec.ts` "keeps portable control messages silent" `[chromium-push-full]`: in one local VM run, no relay device appeared within 5s of the service worker activating (normally 0.2–2.1s). The cause is not identified. A candidate is that `PushSynchronizer.#ensureDevice` lets a thrown `acquireSessionToken` failure escape into `#enqueue`'s catch with no retry, so Turn on could stall until the next reconnect. This is unconfirmed; the next failure needs page console and network diagnostics.
- T11: `push-full-chain.spec.ts` can't run under `--repeat-each`: fixed receiver device ids (`controls-${browserName}`) let a repetition decrypt an earlier repetition's record (`OperationError`), and later repetitions hit `page.goto: net::ERR_ABORTED` locally.
- T12: `mobile-push-budget.spec.ts` `[android-mobile-motion]` ("a push into a long conversation starts within its tap-frame budget at 4x CPU") failed once in CI over its budget: median tap frame 237.3 ms against `< 230` (run 46665516115, job e2e-4-of-4, branch `mac-cmd-w-close-conversation`, in the `@serial` phase with one worker). Not caused by that branch: it changes only the desktop shell, the desktop sidebar's Leave confirm, the action registry and the Mac menu, nothing on the phone chat list, the push or `MessageList`. Locally, with builds whose hashes match CI's, 8 runs each gave medians of 110–131 ms (mean 123) on main 37f58c7c and 119–130 ms (mean 124) on the branch. The spec passed on every main run and was not among the failures of the 20 red CI runs since 2026-11-18. The one CI median we have is about twice the local ones, and a passing CI run doesn't print its medians (only the `push-tap-frames` attachment has them), so the budget's headroom on CI is unknown and may be only a few ms. Open: learn the CI margin, then buy headroom through F28 rather than raise the budget.
- T13: `redaction.spec.ts` "shrinks a deleted message in place inside the viewport" `[chromium]` failed its closing idle check once locally (2026-12-01, branch `v040-feedback`, a 2-worker run of 12 spec files): `expectSettledAndIdle` saw 1 timeout (150 ms, set from an event handler on a `div` in the built `theme-controller` chunk) and 1 animation frame requested from the same chunk, after the redaction had shrunk the row. The same spec passed on both reruns with the same build, and the branch touches only confirmation dialogs and the open panel. Not root-caused: find which effect arms the 150 ms timer after a redaction and why it can outlive the settle wait.

#### Tech debt
- TD1: engine cleanups from the batch 1b review: extract `push_record`, insert with `partition_point`, fold once per turn, `is_chat(&FoldedItem)`, dedupe the legacy membership helpers, replace the `system_server_times` parallel map with typed metadata, round-trip the own-kick reason, re-mark the dirty id when fold/diff fails, move `record.provisional_identity` to `chat_metadata`. Design 26.
- TD2: design 26 should record that per-class prefix eviction can merge system runs once batch 3 folds runs.
- TD3: refresh `crates/engine/data/public-suffixes.txt` (command in its header; vendored 2026-11-12).
- TD4: upload residual risks: the Public Suffix List is the trust boundary; other ports on the same site get the password (only port 443 auto-releases); Bearer tokens go to whatever host a hosted server advertises (same-site check, no prompt); token-login uploads are covered only by unit tests. Design 31.
- TD5: read-state risks to watch: TS formula drift (golden fixtures are mandatory), msgid/exact-time carry through the relay, a slow first launch after a schema migration, mention classification fixed at arrival. Design 24.
- TD6: the Settings slice 1 browser tests were never compared against a base build. Design 29.
- TD7: `dispatchPersistedPageShow` is copied in `connection-resilience`, `direct-peer-return` and `engine` specs; switch them to `app/e2e/page-lifecycle.ts`.
- TD8: own reactions are confirmed from papo's `react`/`unreact` resolving `Ok`, recorded as a local-time own fact with no msgid (papo 40c6722 consumes the labeled echo). Papo's approved reaction-confirm change makes them resolve to `Confirmed { msgid, server_time }` or `Unconfirmed`; switch to it with the papo bump and delete every `TODO(papo-0.1 reaction-confirm)`. Design 25.
- TD9: reactions batch 2 follow-ups: every server row of a reactable desktop transcript is a Tab stop (a roving tabindex would make the list one stop); the toolbar buttons are separate Tab stops with no arrow keys; the picker grid has no arrow-key movement; a reaction change re-renders its row, so focus is handed back by key rather than kept; a failed own reaction can only be retried, not dismissed. Design 25.
- TD10: own deletions are confirmed from papo's `redact` resolving `Ok` once its labeled response
  arrives, like reactions (TD8). With papo's approved confirmation change, `redact` returns the
  confirming REDACT; switch to it with the papo bump and delete every
  `TODO(papo-0.1 reaction-confirm)` on the redaction path. Design 32.
- TD11: F52 papo gaps, each marked `TODO(papo-0.1)`. The engine globs ban masks against `nick!user@host` (`ban_mask.rs`), because papo only compares list entries. It rebuilds `CHANMODES` and `PREFIX` to parse a typed mode string (`mode_string.rs`), because papo's parser isn't public. It asks for channel modes with a raw `MODE #chan` plus a `PING` (`show_modes`), because there is no typed query. It can't remove owner or admin (`-q`, `-a`), because `SetModes` removes only o, h and v by name. Also, `ModesApplied` comes back empty when the server refuses a change with a numeric outside papo's MODE matcher (Ergo's `441` on `+o`), so the engine checks membership first.

#### Server-side asks
- SV1: upload-scoped tokens from concierge instead of login tokens; the file host receives login-capable tokens today. Design 31.
- SV2: command-budget bump (CHATHISTORY/MARKREAD 256, WHO/MONITOR 64) against Ergo's default fakelag needs Luiz's OK and an Ergo restart; the matching papo fakelag proposal is not delivered. Memory.
- SV3: ask the weblounge-server session for a weblounge-client variant of the concierge/scrubber e2e (`tests/e2e/clients/`). Design 31.
- SV4: Ergo DM history is disabled on weblounge, so client-side search cannot cover DMs; a link-preview proxy has no standard and would be an SSRF surface. `docs/design/commands-catalog.md` gap 5.
- SV5: serve `"channel": "beta"` in beta.weblounge.org's `/config.json` (irc.weblounge.org may send `"release"` or nothing); irc.weblounge.org is switching to the client at `v0.2.0` (64b912c4). Design 37.
- SV6: keep each client pin (beta, release) with its version, `{ rev; version; }` from `node apps/tauri/release/describe-version.mjs <rev>`, build `clientPackages.app.withVersion version`, and build the push relay from the beta pin. `docs/RELEASING.md`, design 37.
- SV7: serve uploads on files.weblounge.org with `Cache-Control: public, max-age=2592000, immutable` (the 30 days they are kept). Their names are random and their bytes never change, but the upload location in `services/files.nix` sets no `Cache-Control` or `Expires`, so browsers fall back to heuristic freshness from Last-Modified and revalidate every image once it lapses. B51.
- SV8: deploy Ergo with design 41's two exported patches and `metadata.private-key-prefixes: ["weblounge.org/"]`, `webpush.notify-rules: {enabled: true, default-level: every}`. Design 41.

#### Device checks
- V4: real iOS/Android/Tauri checks of long-press, rubber-band, Dynamic Type and native menus. Design 15.
- V5: compare the mention rule with the server's push matching (soju source not available locally). Design 17.
- V6: phone transitions on Luiz's iPhone 16 Pro (Playwright WebKit on Linux is only indicative).
  Safari on the Mac, Develop > iPhone > the Home Screen app, Timelines, enable Rendering Frames,
  JavaScript & Events, Layout & Rendering; record while opening a busy channel from Chats, tapping
  Back, and swiping back slowly. Check: tap to first moved frame under ~50ms, no frame over 16.7ms in
  the first 100ms, no Paint/Composite records per frame on the moving screen during the slide or
  drag, and in the Layers tab that the screen and its `[data-edge-shadow]` are composited with no
  per-frame repaints. Also confirm the leading-edge shadow still fades on push, pop and swipe.
- V8: stacked channel notifications on the iPhone (design 41 "Stacking settled in step 11"). Put a channel on Every message (`/notify every`), close the app, and have someone else post there:
  1. Home-screen web app: three lines within a minute. Expect one notification for the channel, ending "· 3 new messages", and only the first line sounds or vibrates. If every line sounds, iOS ignores `silent`, and mute is the answer; if three notifications stay, the worker's close of the older one failed.
  2. Then a line mentioning you in that channel: a second notification that sounds, with the chatter one still there.
  3. Five minutes later, another plain line: the chatter notification is replaced and sounds again.
  4. Dismiss the chatter notification, then another plain line within a minute: it sounds.
  5. Open the channel: both notifications go.
  6. Repeat 1–5 in the TestFlight app: quiet lines arrive without sound and without lighting the screen, and Notification Center groups the channel's chatter and mention together.

#### Docs and housekeeping
- DC1: remove stray worktrees and branches (`~/weblounge-client-*`, old `bump-previous-*` pins, `.claude/worktrees/agent-*`); keep `~/weblounge-client-tap-recovery` for reference.
- DC2: update design 14 for the switcher vs command palette split and design 29 for how "Add network" fits Settings.
- DC3: index designs 22–40 in `docs/design/README.md`; only milestone 1 and 41 are listed.

### Done recently
- 2026-11-30: notification rules designed (design 41, `docs/reference/notification-settings.html`); DL5 decided: rules live per account in an owner-only Ergo metadata key. Work is F56.
- 2026-11-24: a DM peer who messages us shows online at once instead of after its `MONITOR`
  reply, which Ergo's fakelag spaces 500 ms apart, so a burst of DMs kept updating the sidebar
  for seconds (the `sidebar-jump.spec.ts` idle audit). A live line from a peer the DM watches
  counts as online, decided from the DM's own watch and the connection's evidence, because papo
  forgets an unshared peer, and lists a new watch, only later; a refused watch (734) doesn't
  count. e11ad84f, 911ebf4e, bfed5609; `direct_peer.rs` and runtime tests.
- 2026-11-23: F55, a phone chat-row swipe only opens the row. The row stops at its 148px of
  actions however far or fast the finger goes, and a released swipe settles open instead of
  closing a DM past 60% of the row; Close and Leave run only from their buttons. The close
  request no longer reports success, which only the full swipe read. `close-phone.spec.ts`
  drives a 330px swipe in 80ms on iPhone WebKit and Android Chromium. Design 15.
- 2026-11-20: fixed a CI flake in `mobile-input-zoom.spec.ts:35` (run 44819612854). Its wait for
  worker control polled `serviceWorker.ready` within `expect.poll`'s 5s, but a first install
  precaches the whole shell at low priority two requests at a time (design 19's bounded
  concurrency, kept so install never competes with first-launch work), which outlasted 5s on a
  loaded runner. `waitForServiceWorkerControl` now waits on worker lifecycle events in one
  evaluate, and the push, service-worker and startup specs' first-install polls use it. Repro: with
  each worker asset fetch held 400ms, the old poll fails at 5s; the helper passes after 13.3s.
- 2026-11-19: fixed a CI flake in `nick-mentions.spec.ts:13`. Its part check filtered system
  lines by the nick alone, which also matched the history's "quiet and talker joined" line: it
  passed on that line before the part rendered and hit strict mode once both were shown. It now
  also requires "left".
- 2026-11-18: fixed two e2e flakes from CI run 44244631268, both test races. In
  `transcript-gaps.spec.ts`, the spec scrolled up before the catch-up rendered, so the list stayed
  at the live edge and the gap row never mounted (4 of 4 with the catch-up held mid-gesture). It
  now waits for the list to overflow first. In `history-integrity.ts`, the chat-row poll read a
  cache badge's text after the server marker had cleared it, and stalled (1 of 190).
- 2026-11-17: history integrity suite (design 39). One assertion, `expectTranscriptMatchesServer`
  (`app/e2e/history-integrity.ts`), compares every message row's msgid with the server's
  `CHATHISTORY`; `app/e2e/history-integrity.spec.ts` runs it, with the chat-list badge and preview
  check, on desktop Chromium and iPhone WebKit across 12 scenarios, and
  `crates/engine/src/runtime/tests/history_integrity.rs` is its engine proptest. Its B20 scenario (an
  open app offline for more than one page) passes since B20's gap backfill landed, and it found
  B33, fixed on the same branch.
- 2026-11-17: desktop copy rework (B21, feedback #12; F43 desktop part, feedback #13; design 15
  "Selection and copy"). A selection inside one message copies exactly the selected text, newlines
  kept, with no `[time] <nick>`; a selection across messages keeps whole log lines and paints those
  rows' time and nick with the selection colours. Copy text sits in the row's More menu and
  right-click menu for every message. WebKit fixes: a triple-click no longer copies the next
  message too, and a drag that starts on a link selects text. Phone copying is unchanged (F44).
- 2026-11-17: F42 done (feedback #3): omnibar chords are readable keycaps, one cap per key at
  12px, 3px apart, tinted from the row's text colour, with `⌘⌥⇧⌃` in the system font; the
  shortcut slot is 116px so Linux `Ctrl Shift ,` fits. Design 14 §Omnibar rows.
- 2026-11-17: image drag and drop (part of F9, #feedback item 4, design 31 "Drag and drop"): a
  file dropped anywhere on the window attaches to the open conversation's composer through the
  same check as paste and `/file` (one `attachableImage`, now with a 50 MB ceiling), with a subtle
  overlay while dragging; an unsupported, unreadable or too large file, several files, no open
  conversation or no file host show an error dialog built on the confirmation dialog's frame. Text
  drops are left alone. `e2e/image-drop.spec.ts` on Chromium and WebKit. The Mac app needs
  `disable_drag_drop_handler()` on its window: Tauri's handler swallows drops before WKWebView.
- 2026-11-17: About in Settings (design 38), on desktop and phone: the chair mark and app name,
  Version, Commit, Built, Channel and Platform, and Copy debug info, which puts the same facts
  (full commit) plus the user agent on the clipboard as plain text. Version is `__BUILD_VERSION__`
  (option A), or the short commit when a build has none. The flake passes the full `self.rev`;
  the page derives the short SHA. The chair mark is a shared `ChairMark`.
- 2026-11-17: Settings → Notifications in the Mac app (design 36 "Notifications where push isn't
  available"): a per-device "Notifications" switch, engine setting `page_notifications` (default
  on), for the page-posted notifications shown while weblounge is open, wherever push isn't
  available but the page can notify. `notificationSwitchKind` picks the push row, this row or
  none; while it is off the page posts nothing and the prompt hides. Real Mac push is F41.
- 2026-11-17: two silent push stalls fixed (design 23). An `Unsupported` reply to `ensure_push`
  now fails visibly in Settings and `/debug push` (`engine: unsupported(<reason>)`) instead of
  leaving the route `probing`; the engine's next requirement (late account) restarts it. A page that
  becomes push owner after attaching to a connected SharedWorker asks with `announce_push_route`.
  Not reproduced as the cause of the irc.weblounge.org Firefox stall; `/debug push` on that tab
  would tell. papo 40c6722 never requests `draft/webpush` from CAP NEW, so only a reconnect or
  account change can lift `NoWebPush` (DL9).
- 2026-11-17: V7, option A versioning checked on the Mac. `cargo test` in `apps/tauri`, the
  release node tests and `.#desktop`/`.#desktop-dev` pass; `release.mjs --dry-run` built through
  `getFlake "git+file://…?rev=…"`, `gh release view` reported v0.2.0 not found (unpublished), and
  the notarized DMG's app is `0.2.0` / `2711` showing `0.2.0+20`. `release-ios.mjs --dry-run`
  now gives both bundles `0.2.0` and the build number (Tauri's `--config` carries the short
  version) and passes `altool --validate-app`, which runs with the build's Xcode environment
  because under the dev shell it reports a valid IPA as 90207; Tauri's IPA zip needs no repack.
- 2026-11-17: shared release versions, option A (design 37, `docs/RELEASING.md`): one `vX.Y.Z`
  tag line for web, macOS and iOS (first `v0.2.0`); `cut-web-release.mjs` cuts it, minor by
  default with `--patch`/`--major`. Builds between tags show `X.Y.Z+N` from
  `describe-version.mjs`: the web build takes `WEBLOUNGE_VERSION` as `__BUILD_VERSION__`
  (`app.withVersion`), the shell `TAURI_WEBLOUNGE_VERSION`. Native short and cask versions are
  the last tag, the build number the commit count; no `web-v`, `desktop-v` or `ios-v` tags are
  made, macOS attaches to the existing tag (one build per tag) and the cask bumps from `v*`
  releases. The push relay builds from the beta pin. Mac checks in V7, server pins in SV6.
- 2026-11-17: release channels (design 37): irc.weblounge.org serves a hand-cut `web-v<semver>`
  release, beta.weblounge.org every green main commit; the native apps load beta and need a new
  TestFlight build only when app-built code changes. The hosted config's optional `channel`
  ("beta" | "release", absent is release) titles beta's tab "weblounge β", and
  `app/scripts/cut-web-release.mjs` plans the tag (first `web-v0.1.0`) after checking the tree is
  clean, `HEAD` is `origin/main` and CI is green, tagging and pushing only with `--execute`.
- 2026-11-17: a Push notifications switch in Settings → Notifications (design 36), shown wherever
  the page can push (desktop browsers, the iPhone home-screen app, the iOS app, the Mac app);
  "Show unread in the tab" stays browser-tab only and the section shows if any row applies. The
  choice is the per-device engine setting `push_on_this_device` (on by default); off removes this
  device's routes (home `UNREGISTER`, relay `DELETE /v1/devices/{id}`) and hides the prompt, on
  asks for permission when needed and registers again. Denied permission shows the switch off and
  disabled with where to unblock it, plus Open Settings in the iOS app (`open_app_settings`). A
  registration that keeps failing (third failed attempt, or at once for an unretried failure)
  shows "Couldn't turn on notifications" with Retry, which skips the relay backoff. Journeys in
  `hosted-mode.spec.ts` ("push settings"); the stub answers `open_app_settings`. Follow-up B12.
- 2026-11-16: reactions in a DM work after a reconnect while the peer stays quiet (they resolve
  the peer when sent, as a queued message does), and a reaction in a DM that cannot be sent to
  shows the failed chip instead of doing nothing. `reactions.spec.ts`, `reactions-phone.spec.ts`.
- 2026-11-16: one row grid for the ⌘K switcher and the command palette (option C of the omnibar
  column audit, design 14 §Omnibar rows): the sidebar's prefix (sign, presence dot, bot icon) and
  bold unread names, a muted network suffix only with more than one network, the palette group as
  suffix except "Commands", and one fixed trailing slot holding the badge or the primary chord
  (all bindings stay in the tooltip and `aria-keyshortcuts`). `omnibar-rows.spec.ts`. Bold
  matches are F38.
- 2026-11-16: an Earthsong theme, asked for by a friend of Luiz's: the Earthsong terminal scheme from
  mbadolato/iTerm2-Color-Schemes (MIT) on warm brown `#292520`, green accent, orange unread and
  mention badge, set in Monokai's Hack. Design 08.
- 2026-11-15: `/file` (part of F9, design 31 "The `/file` command"), asked for by a friend of
  Luiz's. A bare `/file` on Enter or Send opens the system picker for one image inside the gesture,
  clears the text, and the pick becomes the paste chip; a network without a file host shows the
  "no uploads" note instead. It completes and lists in `/help` from the engine's command table,
  which refuses a `/file` that reaches it. Local-Ergo journeys in `e2e/file-command.spec.ts`
  (Chromium, WebKit, iPhone and Pixel). Not yet tried in the macOS app or on a real iPhone.
- 2026-11-15: hidden-mount transcript remeasure. A row that mounted while the page was hidden
  spent MessageList's one-shot foreground remeasure, so catch-up rows arriving on return painted
  with estimated heights (gaps on the first foreground frame). Hidden mounts no longer measure or
  disarm it; the foreground refresh measures every rendered row. Covered by MessageList unit tests
  and an iPhone spacing-audit scenario that grows the viewport while hidden.
- 2026-11-15: hidden-tab unread badge fix. While the page was hidden the engine client held every
  buffer update, so a DM or mention in the open conversation never reached the tab indicator or
  app badge until the tab was shown again. Buffer-list events now apply at once while hidden, in
  engine order (design 02); timeline and member patches still wait, and the dwell still marks read
  only once the page is foreground again. System lines no longer rebuild on every buffer update.
- 2026-11-15: Settings → Notifications, the second Settings section (bell icon from the
  prototype). The "Browser tab" group ("Show unread in the tab") moved there from Appearance; the
  section shows only where a row applies, so the PWA and the Tauri apps list Appearance alone. One
  section registry feeds the desktop nav and the phone root (whose Notifications row reads "Unread
  in the tab" or "Unread hidden from the tab"). Done with it: F22 (a section's page from the folded
  rail, one-click switching checked in the browser), F24 (Up/Down wrap, Home/End, roving tabindex;
  selection follows focus) and F23 (a pointer leaving keeps the rail open while keyboard focus is
  inside). Design 29.
- 2026-11-15: a dismissed "Get notified about DMs and mentions" prompt stays dismissed. The
  dismissal was saved, but the engine worker dropped the async read's reply, so the 2-second read
  deadline showed the prompt again on every launch. The worker now routes every reply carrying
  `command_id` to the tab that asked. Covered by `worker-runtime.test.ts` and the real-engine
  `e2e/notification-prompt.spec.ts` (reload and relaunch).
- 2026-11-15: per-pane members (design 34). The desktop member list lives inside the
  conversation pane: the pane header spans it, the inline list has no header or fade, and it is a
  fixed 232px (`--wl-size-members`) column. Visibility is per channel (never-toggled channels follow
  the last choice) and persists across launches in device storage. Below 232 + 480px of pane the
  list is a drawer inside the pane body that looks like the inline list (no title, ×, shadow or
  dimming; it starts below the pane header, whose Members button closes it, as do Escape and a click
  elsewhere in the pane); phone drawers keep their floating look. Escape in the inline list focuses
  the composer. Local-Ergo journeys in
  `app/e2e/member-pane.spec.ts` and `member-panel.spec.ts`.
- 2026-11-15: typing closes the docked members drawer: a printable key typed in it goes to the
  composer, and any composer input slides it closed (it covers the composer's right edge and Send).
  Type-to-composer forwarding is now blocked by `aria-modal="true"` rather than any dialog role, so
  Leave/Close confirmations no longer leak keys into the composer behind them.
- 2026-11-15: the docked members drawer leaves the composer clear (design 34 decision 13): it
  covers only the transcript, its bottom tracks the composer's top as drafts grow (grid row, no
  measuring), and typing, clicking or sending in the composer keeps it open; Escape in it, the
  header button and a transcript click close it. Supersedes the typing-closes entry above.
  Journeys in `app/e2e/member-pane.spec.ts`.
- 2026-11-15: browser-tab indicator (F33, design 23 Badging). In a browser tab the favicon's
  tile turns brand red and the title gains "(n) " (capped "(99+)") while `appBadgeCount` is above
  zero, and turns grey while the connection indicator shows connecting or an error; unread wins over
  grey. The three tiles (SVG and 32px PNG) are generated from `assets/favicon.svg`, and the page
  swaps the existing icon links only when the state changes. Settings → Appearance → "Show unread
  in the tab" (engine setting `unread_tab_indicator`, on by default, browser tabs only) turns the
  red tile and count off; grey stays. Local-Ergo journeys in `e2e/tab-indicator.spec.ts`.
- 2026-11-15: TD11, the desktop redaction stability journeys run the idle audit. The older-page
  anchor correction requested a frame forever when its remainder was below a whole scroll pixel;
  it now stops once the scroller cannot move and the virtualizer has stopped scrolling. The message
  list marks `data-scrolling` while TanStack's scroll reset is pending, and `expectSettled` waits it out.
- 2026-11-15: typing an exact member nick after `@` and then a space or `, : ; . ! ? )` accepts the mention as if picked (`nick: ` at message start, the terminator kept), on desktop and phone; Tab and IME composition are unaffected. Local-Ergo journey `app/e2e/mention-terminator.spec.ts`.
- 2026-11-15: the phone transcript keeps its latest message above a composer that wraps to
  several lines. Each keystroke's textarea measurement had briefly collapsed the composer, which
  clamped the list's scroll offset one line short of the end. Covered on iPhone and Android, with
  the keyboard closed and open.
- 2026-11-15: message redaction (design 32). A deleted message keeps its time and nick and shows
  3–8 bars seeded from its msgid, one line high, in a per-theme `redactionBar` colour, with
  "Message deleted" for screen readers and copy. Received REDACT, live or from history, in
  channels and DMs, tombstones the row and drops its reactions; the preview falls back to the
  previous message, the unread stub is tombstoned through snapshot merges, and page and pushed
  notifications for it are withdrawn. You delete your own messages from the desktop hover
  toolbar's More menu, a right-click on the row or Delete on the selected message, and from the
  phone long-press sheet, always after a confirmation; the row shows Deleting… and a failure keeps
  it with a toast and Retry. Gated on `draft/message-redaction` plus `labeled-response`. The local
  Ergo fixture allows individual deletes.
- 2026-11-15: reactions batch 3, phone (F26). Long-pressing a message (500 ms, the chat list's
  timing) highlights the row while held and opens a sheet with the message, 👍 ❤️ 😂 🎉 👀 ✅ and
  add reaction, which swaps the action list for the searchable picker; Copy text copies the message
  text. Reply waits for F27; the action list is one entry per item so Delete can join it. Moving
  past 10 px, lifting, a scroll or the back swipe abandons the press; while held, native selection
  and the callout are off for that row, so long-press now opens the sheet instead of selecting text
  on the phone. The lift that opened the sheet never activates what is under it, and Escape or the
  scrim closes it. Phone chips toggle your reaction (32 px, dashed/confirmed/failed); without the
  capability the sheet keeps only Copy text. Local-Ergo journeys on WebKit iPhone and Android
  Chromium (real CDP touch) cover the chip toggle and reload, sheet react with sending, confirmation
  and reload, the picker, Copy text, scrolling and the back swipe; screenshots in Lounge, Lounge
  Night and Black come from `reactions-phone-screenshots.spec.ts`.
- 2026-11-15: smoother phone transitions. Measured push, pop, back-swipe and Settings against local
  Ergo (260-message channel, 29 chats) in WebKit iPhone and Pixel 7 Chromium at 1x/4x/6x CPU with
  traces: the slides themselves were compositor-only, but a push spent most of its tap frame
  remeasuring every row after `document.fonts.ready` even with fonts loaded, and every drag frame
  restyled the whole moving screen through the inherited `--wl-push-offset`. Now the ready remeasure
  is skipped when fonts are loaded (tap to motion at 4x 312 to 146ms, 1x 131 to 81ms; WebKit
  ~115 to ~80ms), and the offset is a non-inherited `@property` with the edge shadow as its own
  layered element (drag restyle 356 to 5 elements; WebKit long drag frames 13 to 1-3). New @serial
  Pixel 7 budget spec. F28, V6.
- 2026-11-15: reactions batch 2, sending on desktop (F25). Chips toggle your reaction; an own
  change shows dashed while papo sends it and turns the error colour with "!" if it fails, and
  activating it retries. Desktop rows show a floating toolbar (👍 ❤️ 😂, add reaction; Reply waits
  for F27) on hover or keyboard focus without moving the transcript, and add reaction opens a
  searchable picker scrolled by category. The engine sends through papo's `react`/`unreact` and
  projects `can_react` per network only when reactions, echo-message and labeled-response are all
  negotiated, so the controls are absent otherwise. Confirmation comes from papo's resolved
  request until the papo bump (TD8). Local-Ergo journeys cover chip toggle with sending,
  confirmation, unreact and reload, a refused reaction and its retry, the toolbar by pointer and
  keyboard, and the picker; screenshots of both Lounge themes come from
  `reactions-screenshots.spec.ts`.
- 2026-11-15: the phone chat list's scroll indicator shows over the rows again (in Black it only
  showed through the 1px dividers). Each resting row's 3D `translate3d` gave it its own compositing
  layer, which iOS stacks above the list's indicator; rows now rest on a 2D `translateX`, and only
  a dragged row gets a layer.
- 2026-11-15: phone chat-row actions. A touch tap on a revealed Close or Leave now runs the
  action: the tap's pointerup used to bubble to the row, snap it shut and make the actions inert
  before the click, so no DM closed and no Leave confirmation appeared. Row swipes are easier to
  start: release velocity is measured over the last 100ms (shared with the pan gestures), so short
  flicks reveal, and the row claims its horizontal touchmove so iOS scrolling no longer cancels a
  slightly diagonal drag. Design 15.
- 2026-11-15: buffer events 5 (F1). Topic changes, live and from history, are standalone lines
  ("mel changed the topic" with the topic in fg on its own linked line; "cleared the topic"). A
  topic card (title, "set by · date", linked topic) shows once after a join that creates the
  channel or ends a kick, never on reconnect or snapshot restore, and on a bare `/topic`, which
  replaces the local topic notice kind. Kick lines name the actor as you or the server when papo
  says so. Modes and NOTICE variants had already landed in batches 3.3 and 4. The phone
  join-summary overlap did not reproduce on Chromium or WebKit phone layouts (live growth, three
  wrap widths, a message after the run); `system-lines.spec.ts` now asserts no row content
  overlaps the next row. Design 26.
- 2026-11-15: B11: the phone chat list rows inherit the theme UI font (the row button had the
  browser default sans); a Terminal-theme e2e asserts it.
- 2026-11-15: Luiz checked V1 to V3 on real devices (upload paste, image viewer, desktop wrapper phase 2 end to end) and they pass.
- 2026-11-14: a Monokai theme from Luiz's wezterm colours: charcoal `#1c1c1c`, green accent, pink
  unread and mention badge, set in self-hosted Hack (400/700, upright and italic) that loads only
  when the theme is active. Design 08.
- 2026-11-14: the Settings section list folds into a 52px icon rail in narrow desktop windows and
  expands over the content on hover intent or focus; Escape collapses it before closing. Design 29
  D13; follow-ups F22 to F24.
- 2026-11-14: desktop sidebar polish, batch 4. Bot DM rows show the transcript's robot in the
  leading column instead of the presence dot: online tint when online, muted at half opacity when
  away, plain muted when unknown; the accessible name reads "nick, bot, …". The engine projects
  `peer_bot` from papo's user record (bot tag, WHO `B`, WHOIS 335) or the bot tag on the peer's
  own DMs, and an unknown answer keeps the last report. The network row's connection dot is now
  centred on the rows' trailing slot column.
- 2026-11-14: four more themes: Black (pure black Lounge Night for OLED), Modern, Terminal and
  Retro. Their fonts (Geist, Geist Mono, IBM Plex Mono, Work Sans, Fraunces, Courier Prime) are
  self-hosted woff2 subsets that load only when the theme is active. New shape tokens `icon` and
  `round` and a `title` font carry square corners, round avatars and serif titles everywhere.
- 2026-11-14: the image viewer's scrim is near-black (`viewerScrim`) in every theme; the phone filter
  chips are 35px tall with a 44px tap target, and their layout-shift test now scopes to the chip
  interaction.
- 2026-11-13: closed DMs are tombstoned in the chat-list snapshot, so a closed conversation stays
  closed across relaunches until new traffic reopens it.
- 2026-11-13: `flake.lock` no longer nests `weblounge-client-previous` pins (`follows = ""`).
- 2026-11-11: phone transcripts show a robot icon for bots (the sidebar bot icon is in progress).
- 2026-11-08: push notifications no longer arrive blank on a locked iPhone: the route key is stored
  as bytes instead of a `CryptoKey`.
- 2026-11-14: transcript rows stay mounted when a row is inserted above them (the history edge
  appearing as a phone conversation opens, older history). The Solid virtualizer adapter rewrote
  its records' keys in place, so every visible row below an insert remounted; this caused the
  mobile typing e2e's "geometry root was replaced" CI flake.
- 2026-11-14: desktop sidebar polish, batch 3. The network row's highlight is now row-shaped
  (row height, radius and insets; the rows below sit one 6px lead lower) and its tile lines up
  with the `#` column as in the prototype. The network row shows a connection dot. DM rows show a
  presence dot in their leading column (filled online, muted ring for away) and end their
  accessible name with ", online"/", away". The engine projects `peer_presence` only from what
  the network tells papo (MONITOR, a shared channel, away-notify); with no report it shows
  nothing, never "offline". Gap: away for a MONITOR-only peer needs `extended-monitor`.
- 2026-11-14: desktop sidebar navigation polish. Channel rows now show the hover/focus close ×
  too ("Leave channel", which asks before PART); DMs keep the instant close with undo. Middle-
  clicking a conversation row closes it the same way, without autoscroll or paste. In the Mac
  app and Tauri, `⌃Tab`/`⌃⇧Tab` (and `⇧⌘]`/`⇧⌘[` on macOS) cycle rows in sidebar order with
  wrap-around; the web keeps `⌥↑`/`⌥↓` only, because browsers own the tab chords (design 14).
- 2026-11-13: inline images, slice 2 (design 30): the full-size viewer. Clicking, tapping, or
  Enter/Space on a loaded inline image opens a PhotoSwipe 5.4.4 viewer, lazy-loaded in its own
  ~19KB gzip chunk, that grows from the slot, zooms (pinch, ctrl/plain wheel, Safari gesture
  pinch, double-click/tap, `+`/`-`/`0`) and pans with momentum. It closes on Escape, its button,
  the backdrop, or a swipe down, and returns focus to the image. The sender, the time and Open
  original sit, light on dark, on a dark viewer scrim in every theme. Specs cover Chromium
  desktop and phone and WebKit phone. Later: moving between a conversation's images, Android
  back, Copy link/Save.
- 2026-11-13: image uploads from the composer (design 31). Pasting an image attaches a chip
  (thumbnail, size, ×) inside the field; Enter uploads it to the network's advertised FILEHOST
  with progress and sends one `caption URL` message, which renders inline. The engine resolves
  the endpoint and authorization: Basic from SASL PLAIN only on the IRC endpoint's own site
  (Public Suffix List), otherwise after a prompt that can remember the host on this device;
  Bearer from the deployment's session token. JPEG metadata is stripped, HEIC/TIFF/AVIF are
  re-encoded, a 413 with `Upload-Limit` shrinks and retries once, and a network without a file
  host shows a note instead. Needs device checks: iPhone HEIC paste, Android paste, the Mac app's
  ⌘V. Later: a switch to forget remembered hosts (`ForgetUploadApprovals`) in Networks settings.
- 2026-11-13: Ergo e2e specs get a fresh account, channel and
  forwarder scope per test (`irc` fixture) and one `expectSettled` helper; CI shards run two workers
  plus a single-worker `@serial` lane (Ergo restarts, fixed-name committed screenshots). See
  docs/design/e2e-isolation.md.
- 2026-11-13: own-nick highlights and mentions now work for nicks with IRC special characters
  (`foo-bar`, `[away]`, `nick|afk`, `a^b`): the nick matches as a whole token under the network's
  casemapping, bounded by text edges or characters that can't appear in a nick.
- 2026-11-13: inline images, slice 1 (design 30). The engine projects each network's advertised
  FILEHOST origin; a message's first image URL on that origin renders under its text in a
  fixed-height density slot (160/240 desktop, 160/200 phone), whose width follows the image and
  whose height never changes, with an error tile for failures and a still first frame under reduced
  motion. Other sites' images never inline, and link previews are paused. Activating an image opens
  it in a new tab. Local Ergo advertises a fake HTTPS file host that the specs drive (held, 404,
  foreign origin, compact, phone). Inline images work on beta once weblounge-server PR #77's CSP is
  live. Next: the zoom/pan viewer, then a natural-size cache in `Space::Cache`.
- 2026-11-13: Settings slice 1 (design 29): theme (System, Lounge, Lounge Night) and message
  density are engine-owned device settings that every tab follows live, painted before the first
  frame from a local copy. Desktop opens a Settings modal from a gear in the sidebar header, the
  ⌘K/command palette "Settings" row, `⇧⌘,` on the web, `⌘,` in the Mac app, or the
  `weblounge:action` page event the Mac app menu will dispatch; the phone pushes Settings from a
  gear in the Chats header. Next slices: the rest of Appearance, Notifications, Networks, About.
- 2026-11-13: numbered conversation jumps on desktop (`⌘1…9` in Tauri and the Mac app,
  `Alt+1…9` on web macOS/Windows, `Ctrl+Alt+1…9` on web Linux). They count the visible sidebar
  conversation rows top to bottom, and holding the jump modifier shows each row's number. Sidebar
  rows now have one fixed trailing slot (number hint, then close, then badge), so the name no
  longer shifts when the close button shows on hover. The Mac app's `__WEBLOUNGE_SHELL__` marker
  selects the native keymap.
- 2026-11-13: the live-preview relaunch e2e keeps its same-account client attached and waits for
  the closed app to detach before sending the missed line, so it really arrives through catch-up.
- 2026-11-13: the fetched-server-marker relaunch e2e waits for the closed app to detach before
  sending MARKREAD, so a still-attached app can't clear the snapshot it asserts is unread.
- 2026-11-13: the read-channel relaunch e2e now waits for the closed page's IRC client to detach
  (NickServ SESSIONS) before sending "closed-app" lines; the dying worker sometimes received one
  live and persisted it, so the relaunch showed 1 unread while catch-up was held.
- 2026-11-13: live-edge failures in the spacing audit attach the transcript geometry
  (scroll offsets, virtual total, mounted edge rows, motion) for the next CI flake.
- 2026-11-13: fixed a WebKit flake in the mobile read-state e2e: it tapped Back while the
  conversation was still sliding in, so the tap missed the moving button and the chat stayed open.
  The spec now waits for the push to settle before each Back.
- 2026-11-15: fixed the same WebKit flake in `close-phone.spec.ts:26` (3 in 40 local runs, once in
  CI): Back was tapped while Undo's reopened DM slid in, so the tap hit the header. Specs can now
  share `backToChats` in `e2e/settled.ts`, which waits for the conversation to settle (40 of 40).
- 2026-11-13: centred the sidebar network header's label in its highlight, moving the extra space
  above it into a margin so the rows keep their place, a signed-off departure (design 09).
- 2026-11-13: pinned the sidebar header's search button to the row's right edge, as in the
  prototype, by letting the brand text take the free space (design 09).
- 2026-11-13: lined the transcript up on one gutter. On desktop, rows, dividers, the typing line
  and the composer box share the prototype's 20px (`--wl-space-transcript-desktop-inline`). On
  mobile, the typing line sits level with the messages (16px) and the composer pill keeps its
  14px wrap.
- 2026-11-14: the desktop Window menu has Next/Previous Conversation (⌃Tab, ⌃⇧Tab), dispatching
  `buffer.next`/`buffer.previous`. The page's action registry prevents default on chords it
  handles, so WKWebView passes them to the menu only when the page did nothing. Open: Luiz checks
  one ⌃Tab press moves one conversation in 0.1.2. `apps/tauri/src/page_action.rs` must stay within
  the page's allow-list in `app/src/actions/shell-actions.ts`; no test spans the two, since the
  wrapper's Nix build sees only its own crate.
- 2026-11-14: the desktop app menu has Settings… (⌘,), which shows the window and dispatches
  design 29's `settings.open` page action; a probe build confirmed the page receives it.
- 2026-11-13: local desktop builds (`.#desktop-dev`, `cargo run`) are `weblounge dev`
  (`org.weblounge.desktop.dev`, a yellow icon from the same generator); only the release package
  overlays the release identity, so LaunchServices can no longer open a local build for the
  installed app's bundle ID. Desktop 0.1.1 links macOS's own libiconv: 0.1.0 crashed at launch
  because the hardened runtime refused the Nix store copy, which other Macs lack anyway.
- 2026-11-13: released the desktop app (design 28) as notarized `desktop-v0.1.0`, installable
  with `brew install --cask luizribeiro/tap/weblounge`. The release script re-signs the Nix bundle
  with Developer ID, notarizes and staples the app and its DMG, and verifies both with Gatekeeper;
  a published release bumps the tap's cask through its reusable `bump-cask` workflow. The app is
  now named `weblounge` in lowercase. Checked a cask install with quarantine: Gatekeeper accepts
  it as Notarized Developer ID.
- 2026-11-13: the macOS wrapper identifies itself to the page (design 27): an initialization
  script defines a frozen, read-only `globalThis.__WEBLOUNGE_SHELL__` of
  `{ kind: "macos-app", version }` so the page can pick native keymaps. Checked in the running app
  on beta: present, frozen, and not replaceable by assignment.
- 2026-11-13: the phone close e2e now waits for Back to settle before scrolling the chats list,
  so the post-pop scroll restore no longer resets its scroll or lands in the idle audit.
- 2026-11-13: kept the sidebar's Undo button inside the close-conversation toast when a long
  nick wraps the message.
- 2026-11-12: removed the desktop sidebar's own-nick footer, a signed-off departure from the
  prototype (design 09); the close-conversation Undo toast keeps its place at the sidebar's bottom.
- 2026-11-12: narrowed the desktop sidebar and its narrow-desktop drawer to 224px through one
  `--wl-size-sidebar` token, a signed-off departure from the prototype's 256px (design 09).
- 2026-11-12: packaged the desktop app as a drag-to-install DMG (`nix build .#desktop-dmg`), an
  HFS+ hybrid built in the sandbox around the unchanged signed bundle; strict codesign passes on a
  copy taken out of the mounted image.
- 2026-11-13: built desktop wrapper phase 2 (design 27): a Dock badge through an injected
  `navigator.setAppBadge`, an unthrottled hidden window, Open at Login (starting hidden), and a
  native `window.Notification` over `UNUserNotificationCenter` (tag replacement, ordered
  post/close, click unhides the window and runs the page's handler), exposed to beta through one
  remote capability. The Nix build re-signs the bundle and asserts the Info.plist binding that
  notifications require. The page-posted notifications it serves were built on the Linux host.
- 2026-11-12: built design 23's page-posted notifications (addendum "Page-posted notifications").
  When this device has no Web Push delivery (no service worker or `PushManager`, push not
  configured, or the home can't deliver) and `Notification` permission is granted, the page posts
  one notification per `msgid` and conversation for the engine's live DMs and mentions in buffers
  that aren't on screen, opens the buffer on click and closes it once read. The prompt now asks for
  permission without Web Push. The local-Ergo journey stubs only the `Notification` members the
  macOS wrapper's shim must provide. Review fixes: a refused Web Lock falls back to posting from
  every tab, and pending push delivery ends after 15 s so the page posts.
- 2026-11-12: built phase 1 of the temporary macOS desktop wrapper (design 27): a Tauri 2 window
  on beta.weblounge.org with the macOS menu, close-to-hide, persisted geometry, a URL-based
  navigation policy (app hosts stay; other http/https/mailto open externally; other schemes are
  dropped) and the brand icon, packaged by `nix build .#desktop`. Builds, unit tests and clippy
  pass and the app launches; Luiz's manual checklist (sign-in, links, ⌘W/Dock, quit while hidden)
  is still outstanding because this session can't see the screen.
- 2026-11-12: shipped phone conversation closing through axis-locked row swipes, long-press action
  sheets and channel details. Direct messages close immediately with a six-second Undo; channel
  actions confirm before PART. iPhone WebKit and Android Chromium journeys cover gesture thresholds,
  vertical scrolling, both Leave paths, native feel and the accepted light/dark states.
- 2026-11-12: made the close-conversation browser journey audit native feel only at its truly idle
  confirmation screen and wait for each Undo toast to disappear, avoiding expected close timers
  and engine work in the idle-waste window.
- 2026-11-12: made rejected `/close` commands side-effect-free for unavailable channel buffers;
  they no longer advance read state, clear notifications, send MARKREAD or strand the read-flush
  guard, while successful direct-message closes still mark through their newest message.
- 2026-11-12: kept a visible but unfocused window drawing. The engine client's render queue now
  follows `document.hidden` alone, so new messages render beside another frontmost app; focus
  still gates read advancing, the New divider, page notifications and the relay lease, so the
  unfocused window does not mark read and shows New on return.
- 2026-11-12: kept a hidden DM's New divider when an own send confirms while the page is hidden.
  Engine events held while hidden used to land a frame after the panes already counted as
  foreground, so the confirmation re-armed divider tracking and the held peer DM read as watched;
  the foreground signal now drains the held events before it reports the return.
- 2026-11-12: kept a hidden DM's New divider when an earlier optimistic send confirms after the
  hidden peer row. Pending own rows now retain the peer boundary from when the send appeared, so a
  later confirmation cannot reorder read presentation; read-dwell and engine mark advances are
  unchanged.
- 2026-11-12: shipped desktop conversation closing across the DM-row ×, context menu, command
  palette and `/close`; channel menus confirm before sending PART, while DM closing marks read,
  clears notifications, offers a six-second Undo and moves focus to the next surviving row. Closed
  DMs now persist per device and reopen with an unread badge on new peer traffic. Focused engine/UI
  coverage and the local-Ergo browser journey protect restart persistence, split-view-compatible
  selection, keyboard access, native feel and the accepted light/dark presentation.
- 2026-11-12: matched the desktop sidebar's compact rows, section typography, aligned sigils,
  badges and interaction states to the accepted close-conversations mockup, and added a reusable
  accessible context menu opened by right-click, Shift+F10 or Menu. Its registry-derived actions
  run against the clicked buffer, Mark as read advances that buffer through its newest committed
  message, Escape restores the row, and the destructive Close/Leave group remains reserved for the
  next task.
- 2026-11-12: kept initial live-edge placement armed while virtual transcript geometry settles,
  using the virtualizer's known extent before the DOM publishes its scroll height; explicit wheel,
  touch, pointer and keyboard intent cancels that command so later measurements cannot reclaim a
  reader-owned position.
- 2026-11-12: added a VS Code-style command mode to the quick-switcher omnibar, filtering and
  recency-ranking available registry actions with group and chord hints; Tauri uses ⇧⌘P /
  Ctrl+Shift+P, web uses ⇧⌘. / Ctrl+Shift+., and a leading `>` switches modes in every shell.
- 2026-11-12: added the desktop ⌘K/Ctrl+K buffer switcher with fuzzy filtering, visit-recency
  ranking, unread badges, accessible combobox navigation and focus restoration; restored a default
  search-icon sidebar launcher with a one-line button variant for review.
- 2026-11-12: made New-divider browser journeys wait for app-observed hidden or unread traffic
  before foregrounding or opening its conversation, instead of treating the peer's server echo as
  proof that the app had received the message.
- 2026-11-11: removed the desktop sidebar's no-op Jump to, Add network and settings controls,
  while retaining the own-nick footer; their unfinished actions remain typed but are absent from
  keyboard and discovery surfaces until implemented.
- 2026-11-11: restored typed IRC notices as committed read-dwell candidates, so viewing a
  push-restored notice advances its read marker and closes the covered notification while local
  UI notices remain excluded.
- 2026-11-11: aligned the cold pushed-notice journey with the signed notice row, asserting its
  icon, weighted sender and upright text while retaining its pre-IRC display and history
  deduplication coverage.
- 2026-11-11: made every live-edge jump release older-history anchoring and loading-edge pinning,
  so a completed or in-flight prepend cannot pull phone readers back to the transcript top. The
  spacing mutation audit now returns with the same user-visible End gesture.
- 2026-11-11: made the interrupted launch-catchup journey wait for the seeded snapshot schema to
  migrate instead of duplicating the engine's current schema version, so later migrations cannot
  leave this persistence readiness check stale.
- 2026-11-11: derived transcript-gap 99+ badges from the actual unfilled ranges, cleared them with
  covering history or a read through the newest known message, and migrated the beta's orphaned
  persisted gap scalar so a restart cannot leave a conversation stuck at 99+.
- 2026-11-11: buffer events 4; classified user, service and server IRC notices, routed server
  notices and WALLOPS to the server timeline, and rendered the signed responsive notice row with
  local-Ergo browser coverage through the socket forwarder's raw IRC injection endpoint.
- 2026-11-11: kept a hidden-page New divider frozen when a delayed own-message confirmation and
  the hidden peer arrival reach the UI together; observing a foreground exit now wins over the
  own-confirmation branch that normally resumes live-edge divider tracking.
- 2026-11-11: made the timeline jump-count journey wait for a confirmed final seed and completed
  initial sync, then drive an explicit top-to-bottom-to-top gesture so older-history re-arming does
  not depend on the virtualizer's previously observed live-edge offset.
- 2026-11-11: made the spacing audit seed its prior-day rows in the platform-local calendar, so
  runs around UTC midnight retain the intended day-divider system-line boundary.
- 2026-11-11: pinned reconnect and lag transcript gaps to keep OS badge counts exact while
  conversation badges and unread dividers reflect incomplete history until catch-up covers it.
- 2026-11-11: made the production older-history fixture establish and persist unread traffic before
  relaunching into history paging. The previous fresh-device launch correctly seeded its local read
  boundary after the already-stored messages, so its desktop unread readiness check could never hold.
- 2026-11-11: made short transcripts page older history without input until they exceed the
  prefetch range, reach their signed Beginning edge or receive a page with no new oldest item,
  with one visible-only request in flight. Browser coverage accepts startup history that is already
  complete instead of requiring a redundant older-page request, and automatic paging waits for the
  engine's first ready history state and timeline content so startup ordering cannot disarm the list
  or request an older page before the latest rows arrive; virtualized total size covers the interval
  before the scroll element publishes its final height.
- 2026-11-11: animated the mounted older-history loader with the signed motion duration, leaving
  reduced-motion static and pausing the animation whenever the transcript is hidden.
- 2026-11-11: kept the in-flight older-history edge visible when a reader reached the transcript
  top, overriding prepend anchoring only for that top-owned load on desktop and phone WebKit.
- 2026-11-11: prefetched older history when user-owned upward scrolling entered a 1.5-viewport
  top buffer, retaining the visible row across each prepend without issuing requests for
  programmatic scrolling, an in-flight page or a completed history boundary.
- 2026-11-11: buffer events 7; represented capped, lagged, unavailable and failed history ranges as
  mergeable timeline gaps, cleared covered markers, and replaced ad hoc transcript boundaries with
  the signed responsive divider family for gaps, history start/loading, empty, day and New rows.
- 2026-11-11: buffer events 3.3; projected channel and member mode changes into folded typed
  system lines with signed wording and icons, redacted keys, desktop raw mode suffixes, and compact
  phone presentation.
- 2026-11-11: buffer events 3.2; routed nick changes to shared channels, matching pinned DMs,
  and the server buffer for own changes, preserving case-only changes inside folded runs without
  unread or highlight effects.
- 2026-11-11: aligned the kicked-channel journey with the signed own-kick warning while preserving
  its read-only composer, reachable Rejoin action, and successful post-rejoin send coverage.
- 2026-11-11: aligned the mobile deep-link timeline test with the signed system-line accessible
  wording instead of the removed temporary arrow-row text.
- 2026-11-11: made the command-registry second-source check recognize hand-written command lists
  instead of incidental protocol discriminants, removing its growing per-file exception table.
- 2026-11-11: buffer events 3.1b; replaced the temporary membership presentation with typed
  system lines, signed desktop/phone visuals and density spacing, collapsible run details, and an
  own-kick warning whose newest kicked row can rejoin the channel.
- 2026-11-11: buffer events 3.1a; folded same-day membership records once per engine turn into
  stable semantic runs, kept split/merge and silent-eviction parity, and removed the app's
  temporary adjacency collapse without changing plain join, part or quit presentation.
- 2026-11-11: buffer events 2; assigned timeline days through the platform local calendar, made
  dividers and membership-run boundaries consume those days, and deduplicated live/history system
  overlap per buffer while retaining historical kicks and departure reasons.
- 2026-11-11: buffer events 1d; removed the legacy transcript protocol events and made the ordered
  `TimelineChanged` patch the sole transcript stream while preserving the app's temporary
  membership-run compatibility projection.
- 2026-11-11: kept `/join` navigation to a projected channel local while its network reconnects,
  focusing joined buffers locally and rejoining cached buffers instead of stranding their drafts.
- 2026-11-11: stabilized the timeline jump-count journey by giving its asserted oldest row a
  deterministic server time before the concurrent multi-client seed.
- 2026-11-11: buffer events 1c-ii; MessageList renders the engine's ordered timeline items and
  derives geometry and jump counts from their patches while the legacy event stream remains live.
- 2026-11-10: chat-list snapshot saves immediately, including push-restored rows and own sends in loading DMs; jump pill counts only newer messages; top-of-transcript history race; read-carry anchored to raw markers; buffer events 1b and 1c-i.

## Known limits

- Palette engine commands with required arguments remain hidden until the action registry can
  collect typed arguments; `/msg`, `/query`, `/join`, and `/nick` are affected.
- The switcher's `pane.open-buffer-right` chord remains unwired while the desktop pane model has a
  single leaf; add Ctrl/⌘+Enter when split panes land rather than creating a second layout path.
- WebKit bug 268797 can leave an iOS Home Screen app on the chat list after a notification tap; we
  deliberately do not guess which conversation to open.
- The dwell, divider, and snapshot flush now share one foreground signal. The push lease still uses
  its existing lifecycle wiring while the iOS push investigation is active; moving it onto the
  shared signal is deferred to the push migration step.
- The 16-buffer stock-fakelag launch stays within its 36-command ceiling (36 measured), but the two
  changed-buffer
  history replies still arrive about 1.5 seconds after their requests. They wait behind
  papo's post-JOIN burst of seven `NAMES`, seven `MODE`, and seven `WHO` commands. Removing that
  delay requires papo to drop redundant `NAMES` after `JOIN` and resolve channel peers with lazy
  `WHO`. Once that lands, restore this zero-fakelag-queue assertion to the launch test:

  ```ts
  expect(
    historyReplyLatencies(wire).filter(({ latency }) => latency >= 500),
  ).toEqual([]);
  ```
- A no-cache launch with seven channels and nine DMs sends 48 commands: `CAP` 3,
  `AUTHENTICATE` 2, `NICK` 1, `USER` 1, `ISUPPORT` 1, `JOIN` 7, `NAMES` 7,
  `CHATHISTORY` 17, and `MARKREAD` 9. Its 17 history commands exceed the default budget of 16 by
  one because cold discovery needs one TARGETS query plus one initial page for each of 16 buffers.
  The 30-day TARGETS discovery window can also omit older DMs on a first launch without a snapshot.

## Progress

- [x] Ship phone conversation closing. Chat rows expose Mark as read plus Close or Leave after an
  axis-locked left swipe, while long press, context-menu keys and the channel details sheet provide
  accessible alternatives. A full direct-message swipe closes immediately, returns an open phone
  conversation to the list and offers the shared six-second Undo; a full channel swipe only reveals
  actions, and Leave confirms before sending PART. The existing engine-owned close, tombstone,
  read-marker and notification flow remains the sole state path. Focused gesture and shell units
  cover thresholds, cancellation, vertical intent and action routing; built-app journeys on iPhone
  WebKit and Android Chromium exercise both close kinds, Undo, both Leave surfaces, scrolling and
  native feel, with accepted captures under `screenshots/close-phone/`.
- [x] Ship desktop conversation closing. Direct-message rows expose a hover/focus × and the
  destructive context-menu action; channels expose a confirmed Leave action that sends PART.
  Registry-derived command-palette and typed `/close` paths share the same close flow, and Menu or
  Shift+F10 retain the sidebar's keyboard route. Closing a DM advances its read marker through the
  newest message, closes covered notifications, retains its timeline for a six-second Undo and
  selects the row below (or above when last). Snapshot tombstones survive restart, reject stale
  discovery and yield to later peer traffic so the DM returns with its badge. Unit, engine and
  local-Ergo browser coverage exercise every surface, PART, restart/reopen, native-feel checks and
  light/dark captures under `screenshots/close/`.
- [x] Restyle the desktop sidebar and add its first custom context menu. Compact row geometry,
  section-label typography, channel sigils, direct-message alignment, count/mention badges and
  hover, focus, active, unread and muted states now follow the accepted light/dark mockup while
  retaining the brief's 256px shell, brand header, network tile and footer. The reusable menu
  renders typed registry actions with accessible menu semantics and viewport-aware placement;
  arrows, Enter, Escape, right-click, Shift+F10 and Menu share one surface registration path.
  Mark as read targets the clicked buffer rather than the open pane. Context-menu rows require
  their own short action labels, so command help stays out and topic editing, split-pane opening
  and confirmation-backed Close/Leave stay absent until their working UI paths land. Focused units
  cover invocation, keyboard focus, restoration and item gating; local-Ergo browser coverage
  exercises both routes, the read marker, native-feel/idle/hidden checks, console cleanliness and
  light/dark captures.
- [x] Ship the command palette. The quick-switcher omnibar now changes to command mode through the
  Tauri-native ⇧⌘P / Ctrl+Shift+P chord, the web-safe ⇧⌘. / Ctrl+Shift+. fallback, or a leading `>`;
  deleting the prefix returns to buffers without replacing the overlay or its accessibility and
  focus-restoration contract. Registry surface metadata is the sole source of visible rows,
  resolved chord hints and groups; contextual availability removes member actions outside channels,
  and hidden, target-dependent or required-argument actions do not become no-op rows. Fuzzy match
  quality and recent action use rank results. Focused unit coverage pins shell chords, availability,
  filtering, ranking and prefix mode changes; a built-app local-Ergo journey opens both routes,
  runs Toggle member list, audits native feel and captures both themes.
- [x] Ship the desktop buffer switcher. The reusable omnibar surface owns dialog, combobox/listbox,
  focus-trap and invoker-restoration behavior for the later command palette. Buffer results span
  networks, exclude server and unavailable rows, rank actual visit recency before activity when
  empty, and score exact, prefix, substring and subsequence matches while preserving unread and
  mention badges. Arrow keys and Ctrl+N/P move, Enter and mouse open, and Escape restores focus;
  the registry supplies ⌘K/Ctrl+K and the launcher label. The sidebar exposes both signed launcher
  treatments behind `SWITCHER_LAUNCHER_VARIANT`, defaulting to the header search icon. Focused units
  cover ranking, filtering, keyboard intent, semantics and shell wiring; the built-app local-Ergo
  journey covers both launcher variants, keyboard/mouse navigation, focus restoration, light/dark
  captures and the overlay-open native-feel audit.
- [x] Land buffer-events batch 4. Typed notice sources now cross the engine boundary, with ordinary
  notices classified as users and server events classified from papo's actor as services or
  servers. Server notices and WALLOPS route by audience without opening a service DM. The shared
  responsive notice row uses the signed icon, identity and trailing-time treatments on desktop and
  phone, while retaining highlights and unverified-sender state. A protocol-aware `/inject`
  control sends raw text or binary IRC WebSocket frames, and local-Ergo browser coverage verifies
  all three sources in both themes and both presentation modes.
- [x] Prefetch older history before the reader reaches the transcript top. Upward wheel, touch and
  keyboard-owned scrolling now request within a named 1.5-viewport buffer only after the
  virtualizer tracks the DOM offset; programmatic pinning and remeasurement stay silent. Loading
  and terminal history state gate duplicate requests, and nonterminal pages re-arm after landing.
  The prepend reuses the anchor-preserving remeasure path with the latest stable visible message
  key so phone and desktop retain the top row within 1 px while a real held page lands. Focused
  units cover the threshold, programmatic movement, terminal state and re-arming; the
  production-profile journey pages through a 300-message channel on desktop and phone, verifies
  one request per page, the loading edge, the final Beginning divider and no terminal request.
  When a reader outruns the prefetch and reaches the top, the loading edge now becomes the
  virtualizer's explicit top target and remains inside the scroll viewport across WebKit's delayed
  prepend correction; backgrounding cancels the finite stabilization frames.
  Its loader rotates with the global connection-motion token only while that edge exists, pauses
  through the shared foreground contract, and becomes static through the global reduced-motion
  token override without component timers or media queries.
  Short transcripts now apply the same 1.5-viewport threshold after mount, viewport settlement,
  foreground return and every nonterminal page landing. They request one unanchored older page at
  a time until content leaves that range or history start arrives, and schedule no request while
  hidden. An unchanged oldest identity and item count stops the automatic chain, so an empty or
  duplicate nonterminal server page cannot loop. Automatic paging also waits for a defined engine
  history state and at least one timeline item, rechecking when content arrives after Ready and using
  virtualized total size while DOM scroll geometry settles.
- [x] Land buffer-events batch 7. The engine has one `record_gap` path for capped catch-up pages,
  unrecovered papo lag, reconnects without CHATHISTORY and failed catch-up; touching spans merge,
  derive unknown unread directly, disappear with their badge when older history covers them, and
  leave with their buffer. Disconnect ranges cap their unread edge at the newest known message so
  reading the loaded transcript to the bottom restores the exact count. Schema-7 snapshots discard
  the old ambiguous scalar, recovering already-stuck beta conversations on their first launch. The UI
  renders the signed dashed range, titled history start with its oldest-day caption, loading and
  empty states through one divider family while preserving day and New rows. Component coverage
  pins every variant and local-Ergo browser coverage exercises a real capped reconnect gap, a
  history boundary and an empty DM on desktop and phone in both themes.
- [x] Project channel and member mode changes into typed system-line runs. Papo's negotiated PREFIX
  and CHANMODES semantics map ranks, masks, channel flags, keys, limits and unknown modes without
  exposing key arguments. Runs fold by actor while retaining each semantic clause; the shared
  fixture keeps Rust and TypeScript reducers in parity. Signed words and icon families cover add
  and remove forms, desktop shows the raw mode suffix, and phone stays concise. Local-Ergo browser
  coverage verifies op, voice and ban rows alone and folded with membership in both themes.
- [x] Route nick changes into typed system-line runs. Other users now fan out to every projected
  shared channel and a continuity-matched old-nick DM, while own changes fan out to shared channels
  and the server buffer. Case-only changes stay visible, exact round trips disappear, live/history
  overlap deduplicates per buffer, and system rows never change unread or mention counts. Shared
  Rust/TypeScript fixtures and the built-app journey cover the channel/DM projection and folding
  with joins, with signed light desktop and phone captures.
- [x] Render typed system lines for buffer-events batch 3.1b. A single wording model now feeds
  visible rows, accessible names, transcript copy and row estimates without storing IRC keys;
  membership runs show three names plus an expandable remainder and reason-bearing per-person
  details. Signed event icons, responsive grids and density-owned spacing replace the temporary
  arrow rows. Desktop system lines share message time/text columns, and four-person runs keep all
  four names instead of abbreviating one as “other.” The newest own-kick row becomes a warning
  with Rejoin only while the channel is kicked. Focused units cover every wording clause, key
  redaction, copy and estimation; built-app local-Ergo journeys cover desktop and touch-primary
  phone layouts in both themes, including collapse, expansion, PART/QUIT runs, kick and live
  rejoin.
- [x] Fold buffer-event runs in the engine. Same-day foldable records now collapse once per turn;
  chats, standalone lines, gaps and day changes close the run. Membership clauses derive from
  each casemapped person's first and last event, nick chains collapse, modes and invites group by
  actor, newest time and smallest-record identity stay stable, and item-boundary eviction retains
  a join flood as one system item. Shared Rust/TypeScript fixtures cover run growth and merging.
  `MessageList` renders the engine's plain join, part and quit people lists directly with the
  existing wording and visuals; its temporary batch-1c adjacency collapse is gone.
- [x] Land buffer-events batch 2. The engine assigns every chat and system record a platform-local
  calendar day; browser builds use the device time zone and deterministic tests use fixed offsets.
  Day changes split the temporary membership projection, while divider boundaries and labels now
  consume `TimelineItem.day` and preserve the stable Today-to-Yesterday relabel. System events
  deduplicate by buffer plus msgid, with the signed server-time/kind/nick/subject fallback and no
  fallback for untimed events. Live/history overlap emits one row, the same QUIT still emits in
  each affected channel, and historical kicks and departure reasons remain available for later
  system-line rendering. Engine, app and built-app local-Ergo coverage includes desktop and both
  phone layout engines, the native-feel idle/hidden audits, and before/after day-boundary captures.
- [x] Delete the legacy transcript events after auditing every consumer. Engine previews, unread
  facts and notifications already derive from the record model; push parsing remains independent;
  transcript copy, last-own selection and read dwell now consume the ordered timeline. Protocol
  generation no longer exports snapshots or per-message append, prepend, update, confirmation,
  retry or membership events. Runtime and app tests assert the atomic patches and their final
  order, while `MessageList` retains the batch-1c app-side membership collapse until batch 3.
- [x] Keep an existing channel navigable through `/join` while its transport reconnects. A reload
  can restore the buffer while the replacement connection accepts requests but its projection has
  not reached `Online`; JOIN now resolves projected channels before the generic offline rejection.
  Already-joined channels focus locally, unavailable or kicked channels still use a real JOIN,
  and unknown channels still reject offline.
- [x] Keep the jump-count history journey's top-row assertion deterministic. Nine independent IRC
  writers can reach Ergo in a different order than the test's send loop, so the row labelled zero
  was sometimes correctly ordered below the virtualizer's top window. The fixture now confirms and
  rewrites that row before releasing the concurrent bulk, matching the spacing audit's ordering
  fence without changing product scroll or jump-count behavior.
- [x] Render the engine's ordered timeline items without sorting or merging them in `MessageList`,
  while retaining the legacy event stream for batch 1d. The app keeps timeline views reactive
  across desktop and mobile shells, and buffer focus refreshes dormant retention without waiting
  for another patch. Live-end suffix changes keep the append path; every other geometry class uses
  the existing anchor-preserving remeasure. The jump pill consumes the store's derived count, so
  older pages and own sends stay silent while catch-up adds only newly appended peer rows. Built-app
  local-Ergo coverage pins engine DOM order through out-of-order times and a moved optimistic
  confirmation, plus older-page, own-send and catch-up jump-count semantics on desktop and phone.
- [x] Include the shared timeline fixtures in the filtered app source used by Nix checks, so the
  Vitest reducer parity suite reads the same golden JSON as the Rust reducer suite.
- [x] Keep the command-registry second-source check precise for timeline protocol variants. The
  system decoder's `nick`, `quit` and `topic` discriminants now have an exact per-file incidental
  allowance without admitting command-name literals elsewhere.
- [x] Keep confirmed own sends newer than a provisional cached row in the launch snapshot. A DM
  whose latest history is still loading now retains its safe cached facts while the newer committed
  preview and activity determine the next launch's first-paint content and order.
- [x] Keep older history pages out of the jump-pill count. A scrolled-away transcript now compares
  each projection update with its previous newest `(time, id)` boundary, so prepends and initial
  loads stay silent while live-end appends retain the existing own/other counting behavior.
- [x] Wait for the virtualizer to observe the reader at the transcript top before requesting older
  history. DOM scroll events can precede the virtualizer's animation-frame offset update; loading
  rows no longer reconcile from a stale live-edge offset and reclaim a user-owned top position.
  The spacing journey now gives its asserted oldest row an earlier server time and waits for wheel
  geometry to settle before comparing retained rows.
- [x] Pin confirmed own sends in the immediate chat-list snapshot. The current send completion path
  already persists through its read-advance turn even when the read mark is ahead; focused engine
  and built-app relaunch coverage now protects the own preview, activity time and ordering.
- [x] Remove the obsolete chat-snapshot lifecycle flush. Every list change already queues its write
  immediately, so hidden, `pagehide` and freeze no longer send a no-op engine command; relaunch
  durability is covered directly by the immediate push-restoration journey.
- [x] Keep a transient snapshot transaction failure from stranding hours-old rows. Immediate row
  deltas now remain at the front of the writer queue until storage recovers: the first six attempts
  are still immediate, then retries back off instead of dropping the delta. This preserves normal
  per-change writes and cross-instance row merging without letting the optimistic in-memory
  baseline hide an uncommitted preview from every later successful batch.
- [x] Keep push-restored chat-list rows current across an immediate background relaunch. Push
  restoration now projects and queues the same immediate snapshot row changes as live and history
  traffic, including when a warm buffer remains provisional while its authoritative history
  refresh is pending. The startup and warm-load paths both persist their previews, times, read facts
  and ordering; they no longer rely on a later IRC event to happen to queue the snapshot. A
  local-Ergo journey restores several changed channel rows, backgrounds and closes the dedicated
  worker, removes the consumed push records, holds the relaunch socket offline, and requires the
  first Chromium and iPhone WebKit paint to contain the final durable order and previews.
- [x] Keep read state stable when authoritative history moves a pushed message a few milliseconds
  past a later-arriving marker. Persisted stubs retain the provisional time and the pure read model
  carries marks across bounded one-second reconciliations only when the provisional time is covered
  by the raw real mark, including after snapshot reload or timeline eviction. Live, fetched, JOIN
  and restored-push marker paths queue exactly one repair only on networks with read-marker support;
  generated permutations compare the complete read projection and check counts against
  authoritative peer-msgid times.
- [x] Keep the phone grouping journey's complete transcript order deterministic. The test used
  rewritten next-minute times for its asserted rows but left ten fakelagged backlog rows at live
  server time, so a run started just before a minute boundary could sort a same-sender backlog row
  between the sender-change row and the row expected to start a group. The backlog now receives
  explicit preceding server times as part of the same fixture.
- [x] Align the rebased MessageList geometry fixtures with asymmetric divider spacing. Retained
  virtual rows now expose the intended cozy-desktop estimate for a first message after a divider:
  its removed 3px top padding makes it 25px rather than the ordinary 28px. Predecessor spacing was
  already part of the size revision, while the retained outer row owns its reactive spacing
  attribute, so the production render identity did not need another invalidation field.
- [x] Reconcile push-restored rows in a warm buffer without an app restart. Push restoration now
  builds papo names through the running client's `NameRules`, so a notification cannot create a
  hidden originless duplicate of an already-open channel or direct. Every restored push remains a
  provisional history edge: it does not advance the authoritative cursor, projects pending/syncing
  state until same-msgid history replaces its text and identity, refreshes a ready buffer after its
  authoritative cursor without inventing a reconnect gap, starts a genuine latest-page load only
  when no cursor exists, retries one failed or timed-out refresh, and requeues history interrupted
  by reconnect.
  Local-Ergo browser coverage backgrounds a loaded PWA on its chat list, silently kills its socket,
  restores a deliberately truncated first line, then opens the buffer from the chat list. It holds
  authoritative history after the connection is online, proves the title shimmer remains until
  reconcile, then requires a positively painted mention, bot attribution and no false skipped-row
  warning. Push-payload coverage pins Ergo's length-limited multiline input. Relay, ciphertext and
  notification privacy behavior are unchanged.
- [x] Keep unchanged visible transcript rows mounted across ordinary appends and measurement
  refreshes. TanStack can replace virtual-item records while `timelineRows` recreates projection
  wrappers; reference-keying either layer let Solid detach a still-visible message between
  Playwright locator resolution and geometry evaluation, so detached computed styles supplied an
  empty `paddingLeft` and produced the intermittent CI `NaN`. Virtual items now reconcile by row
  key, rendered content retains its DOM identity while its source and group shape are unchanged,
  and a regression test pins the unchanged message element across a same-minute append.
- [x] Keep each dormant timeline patch in the same engine turn as its legacy events. Lock-owned
  mutation scopes now drain through one turn finisher before releasing the model, including cached
  target send failures; command dispatch no longer re-locks afterward, so a concurrent papo event
  cannot claim a command's patch. Runtime coverage pins both the failed-send batch and the empty
  dirty set at command return, while parity also covers moved confirmations, optimistic-row
  removal and failed delivery.
- [x] Keep reconnect scroll preservation under actual reader ownership. The resilience journey now
  uses a wheel gesture before its condition-based stability check; assigning `scrollTop` directly
  left the app logically at the live edge, so the new foreground measurement refresh correctly
  returned to the bottom even though the test treated that scripted position as user-owned.
- [x] Keep the command-registry second-source check precise for generated notice kinds. The
  transcript size estimator's `topic` discriminant is now covered by the same narrow per-file
  incidental allowance as the rendered notice switch, without allowing command-name literals
  elsewhere.
- [x] Require meaningful mounted geometry before checking virtual-row contiguity. Every spacing
  checkpoint now declares a minimum row count, waits for stable `data-row-key` rows to reach it,
  and only then compares adjacent bounds, so an empty or single-row render cannot pass.
- [x] Make the away-from-edge append spacing assertion non-vacuous. The journey now waits until
  the unseen row is mounted with measured geometry, proves its key is in the post-append snapshot,
  and requires at least one shared row key before accepting the measured common-row shift.
- [x] Bound transcript row-size caches to the current projection. The desktop shell reuses one
  `MessageList` across buffer switches, so removed row keys are now pruned from both cached
  estimates and revision sources instead of retaining every buffer opened during the session.
  A component test switches buffers and proves the old row leaves both caches.
- [x] Keep nick identity presentation consistent across the transcript and composer. Clickable
  sender labels, action authors, notice authors and in-message mentions now retain the transcript's
  650 weight after the button reset, matching inert and own nicks on desktop and phone. Typing
  nicks and person completions use that same weight and the shared theme-aware nick-colour helper;
  command and channel completions remain unchanged. Built-app local-Ergo journeys cover both
  layouts and themes, with Lounge Night before/after captures at the reference viewports.
- [x] Land the non-rendering half of buffer-events batch 1c. The app now keeps one engine-ordered
  timeline mirror per buffer, applies atomic resets, removals and binary-positioned upserts without
  sorting or merging streams, and classifies suffix, prefix, in-place and mixed geometry. Focused
  buffers retain silently-evicted history; dormant buffers independently cap their oldest chat and
  non-chat items to the engine's two 500-item budgets, and removed buffers release their mirror.
  The same shared fixtures exercise the Rust and TypeScript reducers, including silent eviction.
  A pure jump-count derivation admits only newly appended peer message-family rows while the reader
  is away. Workers broadcast `TimelineChanged` alongside the legacy stream, and `EngineClient`
  validates each item, applies the patch before publishing it, and immediately flushes optimistic
  timeline rows. `MessageList` remains on the legacy stream for batch 1c part ii.
- [x] Land buffer-events batch 1b behind the unchanged app timeline. Every buffer now owns one
  engine-ordered record vector for chat and system records; delivery and dedup facts are keyed
  metadata rather than a second ordering source. Independent chat-record and whole-system-item
  budgets evict only after patch emission, so system floods cannot displace chat and the UI keeps
  already-emitted rows without later removals. The engine's diff baseline is pruned with that
  eviction, keeping it bounded to the retained window; shell resets therefore contain exactly the
  rows in the same turn's legacy snapshot. Each command, papo event, history page, push load and
  send completion emits at most one atomic `TimelineChanged` per touched buffer alongside the
  legacy events; shell attachment emits a reset. Reducer parity covers live rows, shuffled history,
  overlapping catch-up and provisional-push reconciliation. Generated protocol types carry the new
  item family, while the worker deliberately leaves the patch dormant until batch 1c.
- [x] Make IRC `NOTICE` a first-class chat semantic across live events, history replay and push
  restoration. Channel notices stay in their channel; ordinary private notices use the sender's
  verified DM thread, including service nicks until papo exposes typed service identity; typed
  server notices use the existing server buffer. Channel and DM notices share message
  unread/highlight, deduplication and projection behavior, while server-buffer badge behavior stays
  unchanged. Incoming DMs start peer resolution only after their buffer is inserted, so the first
  message or notice installs the guarded direct handle used across reconnects.
  Pushed notices retain their semantic through authoritative same-msgid reconciliation. The app
  renders sender-shaped muted italic rows that break normal-message grouping and use matching
  desktop/phone size estimates. Engine replay tests cover channel, DM, server/service, history and
  push paths; local-Ergo browser coverage pins live counts, trust styling and cold-push
  reconciliation, with Lounge Night captures at the phone and desktop reference viewports.
- [x] Land buffer-events batch 1a as an unwired pure timeline module. It defines the ordered item
  and system-event types, rejects empty system runs and ambiguous record or patch inputs, and keeps
  each membership record as its own temporary fold item. The identity diff owns content revisions;
  its Rust reducer mirror atomically classifies suffix, prefix, in-place and mixed geometry. Shared
  JSON fixtures pin update, reorder, removal and reset behavior for the later TypeScript reducer,
  while generated overlap, page-order and small-window scenarios prove mirror parity through silent
  eviction and stable smallest-record item IDs. Existing runtime and protocol events are unchanged.
- [x] Audit the complete transcript rhythm against the signed prototype and keep decoration
  geometry measurable by the virtualizer. The table is the cozy-density contract; compact and
  comfortable substitute their corresponding density tokens. “Before/after” is painted content
  space unless a row height is stated.

  | Row or transition | Cozy phone | Cozy desktop | Spacing owner |
  | --- | ---: | ---: | --- |
  | New sender / group start | 16px before nick; 0px after content; 0px before after a divider | 3px above and below; 0px before after a divider | Message row, group/one-line density token |
  | Same-group continuation | 6px before text; 0px after | 3px above and below | Message row, continuation/one-line density token |
  | Highlighted group or continuation | Same 16px/6px outer rhythm; band splits it 8px/8px or 3px/3px | Same 3px/3px rhythm | Message row pseudo-element; no added height |
  | Join, part, membership, notice, other system line | 12px before when following a message; 4px between consecutive line rows; 0px before after a divider; 0px after | 3px above and below; 0px before after a divider | System-row context and line-density tokens |
  | Day, New/unread, history loading/start | 20px above, 8px below | 14px above, 6px below | Divider top/bottom density tokens |
  | Reaction chips, inline image or link preview | 4px internal content gap; outer message rhythm unchanged | 4px internal content gap; outer message rhythm unchanged | Inside the message content box |
  | Own, pending, failed, confirmed delivery | Same group/continuation rhythm as any message | Same one-line rhythm as any message | Delivery label is inside the message row and adds no outer gap |
  | Typing status | 24px reserved in the composer; 0px transcript gap | 24px reserved in the composer; 0px transcript gap | Composer, outside the transcript |
  | First row | Its row-kind spacing from the phone list edge | 12px list inset, then its row-kind spacing | List edge plus the first row; no neighbouring-row margin |
  | Last row | Its row-kind trailing space; no list padding | Its row-kind trailing space; no list padding | Last row; live-edge sentinel adds no visible space |
  | Jump to bottom | 0px transcript space | 0px transcript space | Absolute overlay; appearing or disappearing cannot move rows |

  Day/New rows previously used a fixed 34px height and 0px block padding, membership used a
  fixed 34px line box, and notices used a 34px minimum with 8px/8px padding. History progress had
  no visible row. The approved Buffer events family now uses asymmetric divider spacing: cozy
  phone dividers are 18px + 20px/8px = 46px, line rows are 18px + 12px after a message or 18px +
  4px after another line, and every row after a divider adds no leading gap. Cozy desktop dividers
  are 18px + 14px/6px = 38px and ordinary line rows remain 18px + 3px/3px = 24px. Divider top/bottom
  padding follows design 26's integer 10/4, 14/6, 18/8 desktop and 16/6, 20/8, 24/10 phone values;
  the remaining line tokens use their signed density values. During the conversion, the New
  divider painted at 30px while its stale 34px estimate left
  a repeatable 4px seam; explicit line-height tokens and painted-bounds measurement reduce that seam
  to 0px. History prepend, reaction, and width changes could also discard painted fractional
  measurements and temporarily restore integer estimates, leaving persistent 1.5px Android and
  2.25px WebKit seams. Revised rows are now measured by stable row key on their first frame,
  same-count changes retain off-screen cached sizes, and size revisions are cached per row key while
  including delivery state, collapsed membership content and predecessor spacing on both phone and
  desktop. The jump control remains an overlay,
  delivery state remains internal to its message, and a transcript without a scroll range cancels
  no-op live-edge reconciliation so denser system rows do not leave the native-feel audit animating.
  Only a tail append whose existing key-and-size-revision prefix is unchanged retains the active
  virtual range; prepends, splits, and in-place revisions use one anchor-preserving refresh. Virtual
  rows are snapshotted for that transaction so a reaction revision cannot mutate the rendered range
  midway through Solid's keyed render. Nonterminal history pages rearm the top-edge request even
  when the transcript is too short to move away from zero. A later iPhone report exposed rows mounted from a hidden
  catch-up retaining estimate-only geometry through the first DOM transaction and producing a
  reproduced 63px gap after a narrow-glyph long row. Foreground return now performs one keyed
  refresh before paint, while ordinary scrolling performs no full-range mount sweep and Solid alone
  writes row transforms. Multiline text deliberately retains one blank line (`\n\n`), while the
  engine already collapses longer newline runs to one; because a real blank line survives foreground
  changes, no text-normalization policy changed for this disappearing-gap fix. The timestamp
  forwarder now buffers complete IRC lines and complete fragmented WebSocket messages; deterministic
  past fixture times cannot cross a day boundary, and screenshot capture is separate from the
  assertion journey. Local-Ergo browser coverage
  checks every mounted edge, signed phone text gaps, divider asymmetry and system rhythm, highlighted continuation
  band insets, history prepend, live reactions, viewport/orientation and simulated keyboard
  changes, and overlay row stability under CPU throttling. Lounge Night before/after captures are
  retained at 390×844 and 1280×800.
- [x] Keep mention bands inside the existing transcript rhythm. Phone highlights now split each
  group or continuation gap evenly above and below the painted band without changing row geometry,
  while desktop retains its symmetric one-line padding. The idle transcript motion layer no longer
  requests permanent transform promotion, so an opaque mention band cannot cover iOS's native
  scroll indicator; row positioning transforms remain shared by highlighted and normal messages.
  Local-Ergo browser coverage pins text gaps, same-minute continuation bands, live-edge placement
  and idle layer styles in desktop Chromium plus phone Chromium and WebKit. Shared screenshot
  geometry coverage also pins the pseudo-element's full-bleed edges and active light/dark theme
  colour on desktop and mobile.
- [x] Make the relaunch unread journey follow either valid launch ordering. Offline channel rows can
  arrive live before the test intercepts their `LATEST` request, or remain cached-read until that
  request completes; the old journey sampled between those phases and treated only the latter as
  possible. It now proves the initial rows are durable before closing, holds the targeted delta
  when present, and waits for either the held request or the already-complete unread projection
  before asserting convergence. The unchanged CI rerun and repeated CPU-contention runs show the
  engine reconstructed all three unread facts, so users were not affected.
- [x] Isolate every phone-layout journey from the shared IRC account. Each test now registers a
  fresh account, autojoins its unique target channel and selects that buffer explicitly, so an
  active channel retained by an earlier always-on session cannot choose the tested conversation.
- [x] Wait for the hosted reset navigation to finish before inspecting its document. The reset
  token was already claimed before shell cleanup and produced exactly one cache-busting reload;
  the service-worker journey could observe its server request and evaluate in the old document as
  that one reload committed. The journey now follows the reset URL through load and retains exact
  navigation counts before proving a repeated token preserves the rebuilt shell.
- [x] Hold keyboard opening motion at zero until the first render callback after layout commit.
  WebKit can resolve pending play against the prior refresh tick, which made a nominal 2 ms first
  frame paint more than 50 px into the opening motion under load.
- [x] Keep the live transcript flush with the composer when an opening keyboard snapshot hands
  back to WebKit. The reveal now refreshes rendered row sizes directly without clearing valid
  virtualizer measurements; an in-progress live-edge scroll can no longer make TanStack skip the
  refill and leave a grouped-row estimate as a persistent blank gap.
- [x] Prevent keyboard-open iPhones from panning the page when a vertical drag starts in the
  composer. The touch lock now lets an overflowing textarea scroll only while it can move in the
  drag direction, then cancels the move at either cap; one-line textareas, the field wrapper, Send,
  and composer-bar padding remain page-locked while horizontal gestures, long press, active text
  selection, and transcript scrolling retain their existing ownership.
- [x] Make the cold pushed-DM reconciliation journey close only after its background channel is
  durable. An isolated account can become online before the joined channel's snapshot write
  finishes; closing there restored only the DM, selected it as the sole conversation and correctly
  cleared it through the 500 ms read dwell. The journey now waits on the persisted channel row, so
  it proves the offline DM stays unread before reconciling one authoritative history row.
- [x] Make the ready-direct reconnect transcript independent of sub-millisecond scheduling. Its
  live boundary now starts strictly after the nanosecond-resolution TARGETS boundary before IRC
  formatting truncates it to milliseconds, and the test waits for that monotonic condition instead
  of expiring after one second. The runtime cursor was already correct; this was test-only.
- [x] Repair the three layout-related CI regressions after phone transcript polish. The mobile-shell
  journey now asserts the signed-off nick header and deterministic same-minute continuation instead
  of the retired one-line phone row. Bot markers retain their accessible Lucide silhouette and nick
  colour through a one-node CSS mask backed by a CSP-safe same-origin SVG, restoring the 10k-member
  harness from 700 DOM nodes to 385 (384 before the icon change). The keyboard-motion audit now
  distinguishes mobile header grids from desktop message columns; the reported outer-padding
  overlap had no painted-content overlap.
- [x] Keep the desktop composer field and Send button on one shared 40px single-line height. Their
  top and bottom edges are flush for one line, while multiline fields leave the unchanged-height
  Send pinned to the bottom. Chromium, Firefox and WebKit cover compact, cozy and comfortable
  message densities.
- [x] Vertically centre phone composer placeholder and one-line text on iOS. The mobile textarea
  now fills its 44px Send row with an explicit 22px line box and derived symmetric padding, instead
  of bottom-aligning a 40px intrinsic box 2.2px below the field centre. WebKit and Chromium measure
  both empty and typed visual line boxes while retaining multiline growth, cap and caret scrolling.
- [x] Split the production Playwright check into four generated flake checks. Their exact 489-test
  union retains all 44 projects without duplicates, while `--no-deps` prevents the slow-buffer
  project's scheduling dependency from pulling the whole Chromium project into one shard. Local
  shard times were 3.4–4.8 minutes versus 18.5 minutes for CI's unsharded run. The investigated
  11.5-minute dependency job rebuilt unchanged dev/release Cargo artifacts and wasm-bindgen tooling
  despite identical cached derivations, so no source filter was broadened or coverage weakened.
- [x] Polish the touch transcript into sender-and-minute groups. Phone text messages now put a
  coloured, clickable nick, robot marker and timestamp on a dedicated header, keep following
  messages on the full text width, and start a fresh header after sender, minute, divider or
  non-message boundaries. Density tokens own the group rhythm, row estimates and live-edge
  remeasurement account for the two row shapes, reactions remain below the text, and long grouped
  messages wrap inside the viewport. The shared accessible Lucide robot icon also replaces every
  textual BOT marker on desktop, in member rows and in composer suggestions; message-row geometry
  keeps its vertical centre within two pixels of the nick text in desktop and phone layouts.
- [x] Make the restored pushed-DM journey model an actually closed app. It now closes the mounted
  shell before delivery, injects from a controlled non-app page only after its service worker and
  offline state are exact, and gates the IRC WebSocket until the cold provisional row is visible.
  The push uses Ergo's echoed line and `msgid`; after reconnect its provisional row becomes
  the one authoritative history row. The standard plaintext fixture must mark that authoritative
  sender unverified, while the secure engine test covers verified identity reconciliation. Fifty
  original cold journeys, thirty shared-`msgid` journeys and the complete push-notification spec
  stay green.
- [x] Land reactions/replies batch 1. Design 25 fixes the engine/protocol/UI boundaries and the
  signed-off interaction model. The engine now idempotently aggregates received live and history
  reaction additions/removals by target msgid using versioned removal tombstones, bounds facts that
  precede their message, and releases indexed targets with their message windows and buffers. Live
  lookup is direct through the msgid index; nick-keyed actors remain consistent when history omits
  an account tag, while papo-derived ownership remains correct after reconnect. The engine projects
  first-reaction-first summaries with exact actors and own-account state. Desktop and
  mobile rows show read-only wrapping chips in the text column, including own highlighting,
  16-character monospace text reactions, counts and a desktop who-reacted tooltip. A local-Ergo
  visual review also keeps touch chips at the signed-off 32 px size and restores the tooltip's
  token-defined elevation.
  A journey proves a second client's reaction appears live without moving the transcript from its
  edge, survives a history reload, disappears on unreact, and stays gone after reload; sending,
  pickers, phone actions and replies remain later batches.
- [x] Match the empty phone Send treatment to the signed-off composer states: its 34px circle now
  uses the chip and muted tokens at full intensity instead of compounding those colours with the
  desktop empty-state opacity. Built-app Lounge Night captures cover every changed phone and
  desktop state at the requested reference viewports.
- [x] Move phone Send inside a fully rounded composer field as a 34px arrow with a 44px touch
  target. The field grows upward to its multiline cap and then scrolls while Send stays pinned to
  the bottom; desktop Send now bottom-aligns too. The field/entry split leaves room for later reply
  and photo rows, and built-app Chromium and WebKit cover geometry, focus retention and sending.
- [x] Keep hosted sign-in cancellation inside the mounted app's engine ownership. A session that
  requires authorization now unmounts the app before redirecting, so cleanup removes foreground
  snapshot work and closes the client in that order; the abandoned startup also recognizes the
  cancellation instead of starting a second authorization path through the closed client. Engine
  requests made after close reject their promises instead of throwing synchronously, so a late
  pagehide or visibility flush follows the same handled failure contract. A full signed-out, PKCE
  callback, `#lounge` and page-teardown journey now covers WebKit and Chromium without a closed
  client error or a transient unexpected-failure screen.
- [x] Reset each pane's qualified read dwell when the retained foreground-exit epoch changes, so a
  coalesced hidden-to-visible transition cannot mark a delayed peer arrival read before its New
  divider freezes.
- [x] Make the mobile keyboard-motion harness wait for the browser state it samples. Transition
  collection now starts only after both composer and transcript animations mount, and the paused
  paint audit waits for stable virtual-row geometry before cloning the transcript snapshot.
- [x] Make the member-drawer handoff audit independent of WebKit's unsynchronized compositor
  geometry and JavaScript clock. Released returns and closes now compare the generated transition
  start keyframe with the transform held under the finger at device-pixel precision, while the real
  transition-end elapsed time proves the declared motion ran even when no intermediate frame is
  sampled.
- [x] Keep locked iPhones able to decrypt push routes. Web route records now contain exported
  PKCS#8 bytes instead of structured-cloned `CryptoKey`s, and the service worker imports a
  non-extractable key per delivery. On the first unlocked launch, a legacy key record is scrubbed
  to key-free metadata and the existing relay/home lifecycle rotates it once through probing,
  exact unregister, REGISTER and activation. Unit guards walk persisted values for `CryptoKey`s,
  while the full push VM seeds a legacy route and proves its one replacement decrypts the next DM;
  iOS lock-state itself remains device-only verification.
- [x] Preserve read-state transition evidence across delayed browser delivery. The shared
  foreground signal now retains an exit epoch so a hidden-to-visible batch cannot let a later peer
  message move the pane's frozen New divider, and each message list publishes its initial live edge
  on mount so a delayed WebKit intersection callback cannot leave the 500 ms dwell unarmed.
- [x] Make the ten-minute cross-tab push budget wait for its exact boundary lease renewal to reach
  the relay fixture. The fake clock can start the asynchronous renewal before Playwright observes
  its request, so the journey now waits on the unchanged 21-renewal, 25-request budget.
- [x] Keep an on-device, privacy-safe log of the newest 50 service-worker push deliveries for blank
  iPhone notification diagnosis. Each entry records only the worker/shell version, closed outcome,
  fallback and total timing, deferred-write state, code-defined stage timings, and a safe error
  name/reason; bounded log writes run after delivery and cannot affect presentation or receipt
  ordering. Protected-storage diagnosis distinguishes database open and transaction failures plus
  parser Cache API and Wasm loading. Failed database writes remain in the worker's memory for the
  next push or unlocked app event. `/debug push` reads and copies the persisted lines inside an
  installed Home Screen app, and built-app coverage proves a real delivered push appears without its
  text, nick, channel or msgid.
- [x] Land read-state migration step 9. One app foreground signal now treats a visible iOS
  standalone app as foreground and drives snapshot flushes plus every mounted pane's divider and
  500ms live-edge dwell. Pane dwells qualify independently, use only committed server times, and
  send read commands through the greatest held message without exposing viewport state to the
  engine. Each pane keeps one divider mark: watched arrivals stay behind it, leaving the reading
  state freezes it, and an own committed echo resets it. The old component-local foreground
  listeners and three-value divider boundary are gone; visible-pane badge suppression remains the
  sidebar's set-based policy.
- [x] Remove a deadline generic after a slow push is successfully classified as a silent
  `MARKREAD` or `PING`. The coordinator now waits for any in-flight fallback presentation, closes
  only that receipt's notification, and retains final generics for route, decryption and parse
  failures. Unit coverage pins both controls and the intended error fallback; a condition-gated
  Chromium push journey holds real preparation past 1.5 seconds and proves no notification remains.
- [x] Land read-state migration step 8. Snapshot rows now enter the same projected buffer list as
  live rows and retain stable buffer identities while `BufferUpdated` replaces their preview,
  sync, read and activity fields in place. Cached-list staging, promotion, optimistic count
  clearing, `UnreadChanged`, `ReadMarkerMoved` and `read_through` are gone. Direct markers settle
  before launch catch-up can expose unread facts, and every visible desktop conversation suppresses
  its count throughout live-edge delivery.
- [x] Recognize tagged IRC departures while the resilience harness claims the always-on nickname.
  Ergo attaches server-time, account and msgid tags to the holder's QUIT, so the harness now accepts
  the tagged source prefix and retries its NICK only after that observed departure.
- [x] Land read-state migration step 7. Snapshot persistence now queues only changed conversation
  rows and explicit PART removals, starts each write immediately, and merges every row inside its
  storage transaction. Concurrent tabs and late replaced-client writes can no longer lower marks or
  pending advances, discard unread stubs, or overwrite a newer preview; a failed or interrupted
  multi-row update leaves each row wholly old or wholly new, and cursor advances remain conservative.
  A built-app journey proves a remote read is durable before an immediate reload.
- [x] Land read-state migration step 5 on papo's bounded `LATEST` API. Catch-up keeps the newest
  100 messages after a cursor, treats only `page.end` as proof of completeness, persists the oldest
  returned edge for a bounded gap, and projects that gap as `99+` while retaining the newest preview.
  TARGETS reconciliation follows goguma by fetching markers for changed DMs and every DM with
  retained unread facts. The 16-buffer launch remains under 36 commands, preserves unqueued client
  requests, and makes a cached conversation interactive within a 500 ms ceiling while offline.
- [x] Make Chromium push injection wait for service-worker delivery. The shared E2E helper now
  keeps one controller-bound CDP session and waits for a test-build-only receipt emitted after the
  push event's `waitUntil` work settles, so constrained runs cannot inspect notifications before
  presentation or silent control handling completes. Direct-push history reconciliation is pinned
  to remain unread unless the user explicitly advances it. VM run IDs provide fresh machines for
  repeated stateful lifecycle checks.
- [x] Make always-on control nick claims survive the app disconnect race. A 433 now waits for the
  previous holder's observed departure before sending NICK once more, and a scripted harness test
  pins the failing 433, QUIT, confirmation ordering without a timed retry.
- [x] Keep the transcript DOM unchanged when a page becomes hidden. Freezing the New-divider
  boundary now changes only its non-reactive state, so queued engine traffic still appears in one
  visible catch-up. The aggregate native-feel regression and a deterministic message-list fixture
  cover the own-message boundary that exposed the write.
- [x] Scope the mobile-shell screenshot's member assertion to the open Members dialog. The modal
  intentionally retains the scrimmed conversation, so its transcript nick action can coexist with
  the member-row action without making the Playwright locator ambiguous.
- [x] Include the repository's shared read-state fixtures in the filtered Rust source so Nix
  clippy and cargo-test builds can compile the engine's golden tests from the same JSON file the
  TypeScript mirror will consume.
- [x] Define the accepted one-source read-state model in design 24 and land migration step 1 as an
  unwired pure Rust module. Per-conversation marks and gaps merge by maximum, peer stubs converge by
  msgid under a 100-entry cap, and count, mention, frozen-divider, in-app badge, OS badge and
  notification-close projections share one formula. Generated arrival-order properties cover
  push, history, live, server marks, reads and own messages; repository-level JSON fixtures pin the
  later service-worker TypeScript mirror. Existing unread wiring remains unchanged.
- [x] Bound optimistic sends across restored routes and socket replacement. TARGETS now leaves an
  unresolved snapshot DM pending so opening or sending starts its direct-recipient resolution;
  foreground reconnect cancels an in-flight papo request before replacing either local or hosted
  clients; production Ergo metadata confirms the stuck PRIVMSG never arrived before the iPhone
  foregrounded onto a new hosted connection, so that interrupted attempt becomes a visible failure
  with Retry instead of remaining Sending. The hosted token handoff cannot start until that failure
  settles. When the server accepted a message but
  its echo was lost, reconnect history reconciles the matching failed row by server msgid without
  replaying or duplicating it. Local-Ergo iPhone WebKit covers all three paths.
- [x] Land read-state migration steps 2–3. One persisted network cursor now bounds TARGETS, advances
  only after each delta commits, and resumes from the same boundary after relaunch. New conversation
  rows inherit that cursor as their persisted local mark, so pre-follow history stays read while
  later offline traffic is unread. The seed uses the cursor's preceding millisecond as an exclusive
  boundary, preventing a row-creating message at the cursor's millisecond from being swallowed;
  real read marks remain inclusive. This replaces the temporary JOIN-time floor and pushed-row
  provenance exception; production push, launch/catch-up, relaunch, and native-feel journeys cover
  the resulting New-divider and badge behavior.
- [x] Land read-state migration step 4. Schema 6 snapshots persist at most 100 unread message stubs
  and a gap edge per conversation, while the engine derives unread and mention projections from the
  shared read model independently of the 500-row rendering window. Schema 5 preserves its cursor,
  mark and latest position but discards saved badge counts once; changed conversations rebuild their
  facts from server history. This removes cached count bases, push decrements, marker recounts,
  lifecycle zeroing and stored snapshot badges.
- [x] Land read-state migration step 6. Per-conversation pending times replace deferred message ids
  and survive snapshot restore or papo client replacement; one advance path now owns user reads,
  own committed messages and push reconciliation. Reading a push-only row sends `MARKREAD`
  immediately, and an authoritative history copy one millisecond later carries the read forward and
  queues the repaired marker without reviving the badge.
- [x] Keep schema-6 read facts and closed-page notifications consistent after a remote read. A mark
  that covers a bounded unread gap now removes that dominated gap before snapshot persistence, and
  an unchanged cached direct with retained stubs still fetches its server marker during TARGETS
  reconciliation. Engine regressions and the built-app stale-snapshot and full push VM journeys
  cover both boundaries.
- [x] Stabilize push-relay launch and foreground traffic. Repeated connection requirements now
  reuse one route/dead-endpoint reconciliation, while a foreground Web Lock and shared heartbeat
  deadline keep one device lease across brief blur, visibility and tab handoffs; only real freeze
  or pagehide releases it. The cold-launch fixture falls from 13 device-API calls to 5, and its
  scripted ten-minute two-tab session falls from 127 to 25 (21 lease heartbeats, no churn
  releases). Relay preflights are cached for 600 seconds.
- [x] Keep a restored channel push unread across a later reconnect JOIN floor until a real read
  position covers it. Its authoritative history copy retains that push evidence, so the foreground
  dwell closes the existing notification instead of leaving a zero-unread row with no read marker.
- [x] Use an unmarked channel's own JOIN time as its local unread floor. A fresh account no longer
  turns pre-join history or old self-mentions into a launch badge, while an always-on account keeps
  post-join traffic unread and only current-nick matches add mention severity.
- [x] Keep an opened snapshot channel provisional until joined state proves its route live. Cached
  promotion no longer lets reconnect flush a queued send before TARGETS; a channel omitted by a
  successful reconciliation becomes the selected unavailable fallback and fails that send with the
  specific departed-conversation notice, while TARGETS fallback retains cached rows.
- [x] Isolate composer anchoring from other workers' membership traffic and settle open-triggered
  WebKit transcript rows before asserting exact geometry. Lazy history can reveal a new virtual
  window under load, so the paint test positions again after it measures and the composer test
  records only settled rows in its own channel.
- [x] Isolate the member-panel resubscription fixture from two-worker activity on the shared
  launch channel. Its exact member counts now belong to two per-test channels while retaining the
  channel-switch subscription assertions that caught the CI failure.
- [x] Replace a cached direct's provisional edge when authoritative live traffic arrives. Lazy
  TARGETS launch could retain a migrated future cursor and its cached mention base after the live
  message was read, so partial snapshot hydration rewrote the stale badge; live delivery now owns
  the current row, cursor and unread projection before local read persistence.
- [x] Make the opening unread-divider regression exercise the focused live edge, and cover switching
  to a buffer whose server marker arrives before its opening history page.
- [x] Let the launch regression hold one exact delta request while retaining the shared history
  gate's immutable payload and worker diagnostics, so killing the page mid-delta exercises the
  durable TARGETS boundary instead of relying on timing.
- [x] Keep held history-wire commands immutable across delayed release. The E2E gate now snapshots
  WASM-backed WebSocket views before engine memory reuse, while a test-only worker heartbeat, page
  errors, and page/worker release checkpoints make future constrained-run failures decisive.
- [x] Release a held history request through the worker that reported the hold, not whichever
  test worker subscribed most recently. The wire fixture now survives an unrelated worker opening
  and closing between hold and release, and verifies the acknowledgement's instance and port.
- [x] Keep the relay synchronization gate finite when an injected or platform wait resolves before
  its clock reaches the requested deadline. A waiter now sleeps once per observed deadline and
  sleeps again only when another transient failure extends that deadline; frozen-clock and
  concurrent-extension coverage retain backoff without an unbounded microtask loop.
- [x] Make a missing released-history trace identify its test worker and port lifecycle. E2E-only
  wire diagnostics now record worker-instance and port ids for registration, hold, release, and
  close events, and a failed BEFORE assertion prints those events with the tail of its wire trace.
- [x] Hold one unrelated latest-history request at the wire in cached-list hydration journeys,
  so the opened conversation and partial snapshot assertions prove their concurrency contract
  without depending on Ergo fakelag. The shared fixture releases the request only after the
  foreground assertions, while the existing older-page gate retains its behavior.
- [x] Request older Ready history from upward wheel intent even when the transcript is already at
  the top and the browser cannot emit another scroll event. The regression now drives Chromium's
  real wheel default action instead of splitting synthetic input and programmatic scrolling across
  browser round trips, while retaining the no-eager-page and no-title-shimmer checks.
- [x] Keep concurrent unknown push routes at 404 under SQLite write contention. Route lookup no
  longer takes an immediate write transaction merely to expire unrelated probes; only an expired
  matched probe enters the retirement transaction. Relay database work is bounded below the
  service task limit, busy/locked responses return retryable 503s, and every internal failure is
  logged once at warn with its safe Display text.
- [x] Bound cross-tab push synchronization without delaying the designed per-tab foreground
  leases. One Web Lock owner now reconciles the shared device and routes; unchanged targets and
  activations are idempotent; transient relay failures use capped jittered backoff and readable
  `Retry-After`, while permanent recovery and leases remain immediate. Page-lifecycle ownership
  handoff covers suspension and crashes without holding the lock across synchronization work. Two
  tabs, visibility flips and a no-CORS 429 stay within the device-API request budget measured below.
- [x] Reproduce the louro one-unread DM as a stale papo target after hosted reconnect. Firefox now
  keeps the SharedWorker conversation open while Luiz sends, the bot replies within three seconds,
  and the read dwell resolves that reply through the replacement client before a clear reload.
  Ergo's marker must advance from the own-send time to the exact reply time, with no
  `engine.mark_read_failed` diagnostic.
- [x] Cover a newly read DM across a failed snapshot commit independently of server read delivery.
  Firefox verifies the exact server marker, retries the cleared projection, and relaunches a fresh
  SharedWorker from the zero-unread snapshot.
- [x] Retain the latest chat-list snapshot across transient storage transaction failures.
  The writer now reports a failed cache commit and retries the coalesced authoritative projection,
  so a Firefox SharedWorker relaunch cannot restore stale unread badges after the live list cleared
  them.
- [x] Resolve every queued read target from the active papo client's name rules at flush time.
  Hosted foreground recovery can replace the client while retaining an offline read; the queue now
  keeps only stable buffer identity and time, so the fresh client produces the typed channel or nick
  used for `MARKREAD`. A hosted SharedWorker journey reproduces the lost cross-client marker against
  local Ergo and proves the server receives it without `engine.mark_read_failed`.
- [x] Restore a cached DM's writable snapshot row when live traffic follows TARGETS declaring the
  cached row vanished. The live message now establishes the current authoritative edge even for an
  existing buffer, so a local read can persist its cleared badge while other rows still hydrate.
- [x] Split the cross-device Apple MARKREAD journey's reopen check into its own serial test. It
  booted the app three times in one 30 s test; on loaded CI VMs every assertion passed and the
  second device's context close crossed the budget (main run 43562543132).
- [x] Make the cross-device Apple MARKREAD fixture wait for the reading IRC session's push route
  before asserting relay drops. Ergo excludes that session's originating endpoint, so the stable
  production result is one dropped control for the other Apple route, not a race-dependent two.
- [x] Remeasure the live virtual transcript before an opening keyboard snapshot reveals it. WebKit
  can defer virtual-row placement after the one-step mobile layout commit; the frozen animation
  stayed correct while its replacement retained stale, overlapping transforms. The handoff now
  settles every rendered row and the live edge before the existing two-frame snapshot teardown. A
  component fixture withholds ResizeObserver delivery through teardown and proves the covered live
  rows are overlapping before the handoff remeasures them.
- [x] Replace launch and reconnect's eager per-buffer history sweep with one `CHATHISTORY TARGETS`
  diff against the persisted sync boundary. Unchanged cached rows remain authoritative without
  network work; changed rows fetch one capped page after their exact cursor, opened cached channels
  fetch Latest on demand, and direct identity and marker queries stay limited to opened or changed
  DMs with a nonzero cached badge. A stock-fakelag Ergo journey with seven channels and nine DMs
  cuts launch history commands from 17 to 4 with no `MONITOR` and at most seven `WHO`, while
  Chromium and iPhone WebKit verify selected-buffer priority, cached previews, badges, pushed
  channel markers, and cold launch.
- [x] Keep a locally read restored-push DM clear while its exact server marker remains deferred.
  Cached-frame hydration now clears the visible badge immediately, and the row-wise snapshot merge
  updates only that cached badge until authoritative history replaces the rest of the row.
- [x] Flush a complete pending chat-list snapshot when the page is hidden instead of leaving its
  first write behind the 750ms foreground throttle. An iPhone WebKit journey restores an unread DM
  among several channel histories, reads it, backgrounds immediately after hydration, and proves
  the next launch's cached frame is already clear.
- [x] Move the typing line into the composer (Luiz's dogfood request). The composer reserves the
  24px line above its field and draws no top border, so the transcript runs straight down to it and
  typing changes move neither. The transcript surface lost its typing grid row, and keyboard motion
  offsets the transcript by the committed open-composer height instead of fixed typing-row terms.
- [x] Keep opening an already-current conversation instant by separating latest-edge hydration from
  user-requested older paging. A ready buffer ignores the opening request, reaching the transcript
  top still sends `CHATHISTORY BEFORE`, and older loading stays out of the title shimmer state.
- [x] Make CI-loaded WebKit fixtures observe settled state instead of the first visible virtual
  row: concurrent keyboard traffic now ends with an ordered IRC barrier, transcript gestures and
  hit tests require three identical animation-frame geometry snapshots, and startup recovery closes
  its timed-out intercepted request before retrying. Stressed repetitions and all four affected
  WebKit mobile projects stay green.
- [x] Match CI regressions to the normal-flow typing row: WebKit transcript checks now require
  visible text rather than fractional clipped padding, keyboard motion distinguishes padding-box
  contact from content overlap, and slow-buffer hydration permits its concurrent marker query while
  still rejecting history, identity, or marker-write work queued ahead of the opened conversation.
- [x] Keep visible spaces around coloured nicknames in the fixed-height typing row by rendering
  its wording as one clipped inline sentence instead of separate anonymous flex items. Real-Ergo
  Chromium and iPhone WebKit coverage measures the painted gaps for one and two typers while
  retaining long-name truncation and the several-people fallback.
- [x] Put the permanent 24px typing row back in normal flow between the transcript scroller and
  composer. The scroller now ends at the row instead of extending under an overlay, so virtual
  geometry no longer owns a typing reserve or rounds fractional measurements to reach it; built-app
  iPhone WebKit coverage keeps long transcripts and keyboard motion pinned to their physical edges.
- [x] Preserve fractional WebKit row measurements while rounding the virtual transcript's scroll
  extent up to the next device-independent pixel. Integer `scrollTop` can now reach far enough for
  long-history, command, appended and New-divider rows to end at or above the permanent typing
  reserve; hit-test diagnostics identify the actual covering element if text clearance regresses.
- [x] Drive nickname-originated back-swipe continuations through the stable mobile shell after
  reacquiring a virtualized tap target. Row replacement can no longer strand synthetic move or
  release events on a detached node, while the compatibility click still has to be consumed.
- [x] Put the permanent typing reserve inside virtual transcript geometry so initial end-scroll,
  append follow, live-edge detection and anchoring all stop above the empty overlay. Desktop
  Chromium and iPhone WebKit now keep long-history `/version`, received, sent and New-divider
  unread rows visible and hit-testable without manual scrolling, while short transcripts and
  keyboard motion count the CSS-exported 24px reserve exactly once.
- [x] Derive chat-list activity, preview, ordering and snapshots from the newest committed message
  visible in the transcript. TARGETS and cached activity remain provisional only until history
  loads; local notices, reactions and typing cannot create phantom row times. Built-app local-Ergo
  coverage reproduces reaction-only TARGETS activity in desktop Chromium and iPhone WebKit.
- [x] Preserve an IRC server-time millisecond across the browser's `SystemTime` boundary instead of
  truncating sub-microsecond platform drift into the preceding millisecond. Papo-wire coverage marks
  a `.377` message at exactly `.377`; fresh-Ergo Chromium and iPhone WebKit coverage observes the
  marker from a second client before navigation, then proves the badge stays clear after live relaunch.
- [x] Retain a locally cleared push-row read after the user leaves its conversation or the
  connection drops. Once history verifies that exact msgid, send the authoritative server-time
  marker even while another conversation is selected; a local-Ergo WebKit journey holds history
  offline, verifies the marker from a second client, and relaunches with zero unread.
- [x] Reconcile a provisional pushed row with its authoritative history copy by `msgid` even when
  their server-time tags straddle a millisecond. The push parser and worker retain the pushed tag
  verbatim; history replaces that time on the same engine row, and only the authoritative time can
  produce the deferred MARKREAD.
- [x] Keep startup chat-list snapshots writable after a brand-new live direct arrives by treating
  its authoritative live cursor as a complete current row while retaining `BEFORE` paging for older
  history. A fresh-Ergo desktop Chromium and iPhone WebKit relaunch journey covers an empty channel,
  reply-tagged direct traffic, closed-app unread, server `MARKREAD` verification, and exact cached
  and final-live row convergence.
- [x] Keep the permanent typing reserve effective under the production CSP with one CSS Module
  value exported at build time to transcript geometry, so mount timing and missing computed styles
  cannot erase it. Preserve WebKit's fractional row measurements, and treat a swipe-completed
  detached nickname as already unable to receive its compatibility click.
- [x] Keep the permanent typing reserve effective under the production CSP by owning its 24px
  token in CSS and reading that token for transcript geometry after mount. Preserve WebKit's
  fractional row measurements so the newest line cannot cross the reserve, and reacquire visible
  transcript hit points after each mobile navigation before driving swipe gestures.
- [x] Mark the greatest committed chat server-time at the live edge instead of the last delivered
  UI row. A live message can overtake a reconnect `CHATHISTORY AFTER` page, leaving an older row
  appended last; choosing that row kept newer unread state and sent Ergo a non-advancing MARKREAD.
  Papo-wire coverage proves the ordering, while desktop Chromium and iPhone WebKit retain bot
  traffic clearing and reload persistence.
- [x] Preserve the engine's canonical timeline order when reconnect catch-up or unsolicited
  playback lands behind a newer live row. Interleaved `CHATHISTORY AFTER` now replaces the visible
  bounded window in engine order, while edge pages stay incremental; the built-app Chromium and
  iPhone WebKit regression asserts that the older row is visibly above the newer row.
- [x] Keep the cached chat list converged with late server read markers, and throttle whole-record
  rewrites without starving them under continuous traffic. Built-app desktop Chromium and iPhone
  WebKit coverage reads from another client, relaunches twice, and interleaves a newer live line
  with restart catch-up so cached badges and previews match the complete live projection.
- [x] Keep the 500ms read dwell attached to continuous foreground live-edge visibility instead of
  restarting it for every committed row. A local-Ergo regression interleaves four bots' messages,
  NOTICE, multiline and typing traffic at one-second per-bot intervals on desktop Chromium and
  iPhone WebKit, then reconnects after reload to prove the server marker retained the cleared badge.
- [x] Keep the unread `New` boundary out of a conversation being read at its live edge, including
  visible iOS standalone PWAs whose WebKit focus signal is false. Divider placement and both read
  dwells now share the push foreground authority; hiding proactively freezes the last visible row
  so deferred delivery still gains a boundary. Local-Ergo DM coverage retains `New` while hidden
  or scrolled up and rejects even a transient divider for focused arrivals in Chromium and WebKit.
- [x] Preserve real DM typing across engine and iOS shell boundaries: opening a direct now projects
  papo's retained pre-buffer typing snapshot, and transient toasts sit above the permanent typing
  slot. Built-app iPhone WebKit coverage uses an authenticated peer with account and server-time
  tags, a verified outgoing thread, mixed-case own nick, lowercase target, hidden-screen active
  refreshes at three seconds, and `done` immediately before the peer's reply.
- [x] Project engine-owned typing state through the mobile shell instead of dropping it between
  `MobileShell` and `MobileScreen`. Built-app local Ergo coverage now requires a peer's DM typing
  indicator to be visible, unclipped, uncovered, inside the iPhone WebKit viewport and above the
  composer before checking the transcript's permanent reserve.
- [x] Match the transcript's permanent bottom reserve to the 24px typing overlay, so its opaque
  background cannot clip the newest message when empty, active, or after a send. Built-app local
  Ergo coverage measures a desktop channel and standalone iPhone WebKit DM without moving geometry.
- [x] Keep the Chromium push fixture's CDP delivery session attached for each page lifetime, so a
  successful `deliverPushMessage` acknowledgement cannot be followed by detach discarding the
  queued event before the service worker receives it. The cold pushed-history journey stays green
  across 100 two-worker repetitions under the pressure that reproduced the loss.
- [x] Keep mobile back-swipe repaint coverage deterministic with activity-sorted Chats by opening
  the visible filled DM whose pixels it captures, instead of letting automation scroll the inactive
  channel into view behind the pushed screen.
- [x] Sort mobile Chats across channels and direct messages by newest activity for every filter and
  search, preserving engine order for ties and inactive rows. Cached and live projections share the
  same ordering path, desktop order stays unchanged, and a pressed row holds position until release.
  Local-Ergo coverage proves a DM rises first and a later channel message moves its channel above it.
- [x] Expose a privacy-safe, in-memory foreground and push-lease event log in `/debug`, including
  iOS standalone inputs, acted-on foreground transitions, typed lease results and copyable wall and
  monotonic timestamps. Unit coverage bounds the 200-entry ring and drives fake lifecycle events;
  local-Ergo Playwright observes blur, visibility and focus entries in newest-first order.
- [x] Keep the prototype-height typing indicator over the transcript's reserved bottom padding,
  so it stays outside composer geometry without adding 24px to mobile live-edge and keyboard-motion
  gaps. Composer-anchor fixtures no longer contribute `an`-matching speakers to the shared
  completion history; typing remains absent from completion ranking.
- [x] Persist authoritative chat-list rows without waiting for every background history. Each list
  update now atomically merges loaded rows into the in-memory snapshot while retaining cached rows
  that are still pending, syncing, or failed; local read clears wake the pending write immediately.
  A built-app Chromium and iPhone WebKit relaunch clears a cached DM while the rest of the list is
  still hydrating, and the engine regression preserves an unresolved channel's cached projection.
- [x] Collapse Web Push alerts to one notification per conversation even when the platform ignores
  native tags: present the latest DM or mention first, append the receipt-ordered unread ledger count,
  then close older identity-revalidated notifications within fixed scan bounds. Built-worker tag-less
  coverage delivers three Iris DMs and leaves the latest tappable notification with `3 new messages`;
  the unmocked Ergo, relay and browser-worker chain remains green.
- [x] Keep mobile transcript anchoring synchronous when resolving per-buffer send-failure notices,
  so composer resizing and cold or warm keyboard motion finish at the live edge.
- [x] Pin papo `1f87c93`, which retains shared MONITOR leases and emits `MonitorOnline` when an
  unshared peer returns. The engine refreshes its guarded handle on that event, queues sends while
  the handle resolves, and drops connection-local continuity pins when their IRC session ends.
  Built-app local-Ergo coverage confirms the reply while visible, hidden, and reconnecting without
  bypassing guarded identity; the direct-title shimmer settles in every case.
- [x] Keep an installed iOS PWA's foreground lease authoritative while its visible page reports a
  false focus signal, so a blur from the keyboard or system chrome cannot release a lease and
  present burst DMs already visible in the open conversation. The real Ergo/relay/worker journey
  holds all three DMs, presents none, and proves the interleaved reaction `TAGMSG` is not pushed.
- [x] Make notification taps durable across iOS suspension, discard, relaunch and rejected focus:
  atomically consume one short-lived route intent on startup and foreground lifecycle signals,
  retain it through cached/live buffer replacement, cancel WebKit's default click handling, and
  fall back from focus to navigation or a new window. Built-app Chromium and iPhone WebKit coverage
  opens the routed DM from open, discarded and closed states.
- [x] Keep failed-send notices with their owning conversation, reserve the direct-target-gone copy
  for direct sends, and let a failed initial history page end cached-list hydration without claiming
  the buffer is synced. Production-profile mobile coverage restores a closed-app DM from cache while
  its peer is actively typing, then proves the title settles and a reply confirms without the notice.
- [ ] Papo question for Luiz: `1f87c93` still returns `TargetGone` when a non-shared direct receives
  MONITOR `730` and an account-tagged `+typing=active` TAGMSG for the expected account, then has
  `WHO nick %na` finish with `315` but no matching `354`. Add the focused papo-testing scenario
  `direct_ref_accepts_event_identity_when_who_omits_row` and decide whether the proven event identity
  should survive the missing WHOX row. WebLounge must not work around it.
- [x] Scope failed-send notices to their owning conversation. A built-app local-Ergo regression
  queues a DM while offline, removes the peer, reconnects, observes the direct-target-gone failure,
  then proves that opening a channel does not carry the DM notice with it.
- [x] Stop an opened conversation title from waiting for whole-list cache hydration. With 20 cached
  buffers and 16 real local-Ergo DM histories, the target was `Ready` as soon as its labeled
  CHATHISTORY reply arrived while staged live-buffer updates left the visible snapshot row syncing.
  Cached staging now reconciles only the typed sync state through the durable draft key; badges,
  previews and the list swap remain staged. The title settles while background buffers still load.
- [x] Join portable Firefox notification-ledger closes to the control push lifetime, so a worker
  cannot terminate after applying MARKREAD state but before publishing the cleared notification list.
- [x] Prove released mobile swipes start from the finger through the CSS transition's generated
  keyframe, avoiding WebKit's unsynchronized accelerated-transform geometry and animation clocks.
- [x] Keep multi-push browser fixtures on one route key, and surface service-worker preparation
  errors in their assertion output so a fixture rekey cannot masquerade as a slow parser or store.
- [x] Bound upgrade-fixture push-route inspection so an IndexedDB stall reports its own failure,
  and close legacy migration connections on version changes and failed reads.
- [x] Make late push fallback replacement condition-based instead of wall-clock-polled, and keep
  failed-preparation generics distinct without making them replacement candidates.
- [x] Make late push fallback replacement atomic through a private native tag, so a dismissed or
  unobservable fallback cannot stall its push or later receipt-ordered commits; tidy an older
  private-tag replacement without letting an earlier push close the current or a newer push.
- [x] Keep Chromium's full-chain push injector attached for the serial lifecycle, so ending a CDP
  session cannot discard a queued service-worker delivery before its `waitUntil` work begins.
- [x] Replace a receipt-deadline push fallback when its detailed notification becomes presentable,
  without risking the already-visible fallback or double-counting its badge.
- [x] Gate the resilience fixture's account-settings nick takeover on authoritative MONITOR state,
  so buffered or replayed QUIT lines cannot release a still-connected app nick.
- [x] Keep independent push-reopen coverage scoped to its own route endpoint, regardless of Ergo's
  subscription ordering or retained endpoints from other scenarios.
- [x] Keep active push routes through app-open connection transients: unsupported snapshots are
  non-destructive, late own-account confirmation rechecks registration, and the full relay journey
  closes and reopens the app before proving the route and delivery remain live.
- [x] Make the relay own push route identity and converge deployed browser state: target-upserted
  devices, one home-keyed route, exact dead-endpoint cleanup, one engine ensure per connection,
  daily refresh, presentation-first bounded serialized worker delivery, read-marker-bounded
  MARKREAD/PING cleanup, and live subscription recovery.
- [x] Generate the engine's typed localization-key inventory with the protocol bindings, so the
  app strings cross-check no longer reads Rust source outside its Nix derivation.
- [x] Recover push registration after refusal and upgrade without accumulating subscriptions:
  select the current route before cleanup, unregister every exact stale Ergo endpoint before relay
  deletion, bind queued failures to the route that failed so a later successful replacement cannot
  be retired, converge duplicate active routes to one, and make every delivered worker push visible
  while duplicate `msgid`s retain one badge count.
- [x] Drive the unmocked push lifecycle through NixOS Ergo, the production-shaped relay, papo's
  HTTPS receiver, and Chromium's service worker across upgrade, reconnect, key rotation, multiple
  tabs and devices, MARKREAD filtering, missing keys, and registration refusal. Relay health now
  reports duplicate active routes, and the production build proves the test feature stays absent.
- [x] Keep production push handling live in the isolated classic service-worker bundle by sharing
  worker defines across both Vite passes and verifying its required listeners and import-free output.
- [x] Converge duplicate relay routes server-side when a replacement activates, so stale home
  subscriptions receive 404 without affecting another device or pinned home.
- [x] Harden the reviewed push redesign before deployment: bound failed service-worker update
  waits, forward urgency, scope and acknowledge bounded dead-endpoint cleanup, preserve local keys
  through relay failures, anchor fallback deadlines at receipt, and migrate deployed push state to
  a new database without blocking on old pages.
- [x] Close the full-CI push findings: keep a rejected notification attempt alive through its
  fallback retry, preserve cleanup metadata in cold-history coverage, and make relay lifecycle log
  coverage exercise a real legacy-route convergence while passing workspace rustfmt and clippy.
- [x] Keep successful push presentation distinct from slower persistence: disarm its receipt
  deadline once shown and retain every delivered badge increment.
- [x] Prevent an older read watermark from closing a newly presented same-tag notification.
- [x] Decouple concurrent push presentation from receipt-ordered persistence so slow storage cannot
  consume the next notification's deadline.
- [x] Keep every push failure path receipt-ordered, retry transient preparation and rejected
  presentation through the receipt deadline, bound all worker database operations, count generic
  fallbacks, and revalidate notification identity immediately before read-marker cleanup.
- [x] Make push CI fixtures model their intended ownership: take the engine offline before a cold
  pushed-DM restore, and assert the schema-3 worker state without granting engine markers cleanup
  authority.
- [x] Bound rejected push presentation with backoff, request fallback before the delivery budget,
  isolate commit failure from presentation, ignore marker-covered delayed pushes, and give page
  IndexedDB work a separate longer deadline.
- [x] Persist worker unread state by `msgid`, retaining explicit unknown engine baselines, so badge
  counts survive same-time messages, redelivery and delayed IndexedDB completion.

## Status

- **Milestone 1 (design):** done. Docs in `docs/design/`, signed off by Luiz on 2026-10-27. Engine edge cases from papo's maintainer: `docs/design/edge-cases.md`.
- **Milestone 2 (vertical slice, both shells):** in progress.

## Milestone 2 tasks

Each task is one fresh codex session, reviewed before the next starts. The orchestrating session pushes `main` to https://github.com/luizribeiro/weblounge-client after each reviewed task; codex sessions never push.

1. [x] Flake, Rust workspace (papo pinned by git rev), SolidJS app skeleton, and Cachix-backed
   GitHub Actions that cache shared Rust, wasm, app, and relay dependencies once, then build each
   uncached flake check in parallel behind one required status.
2. [x] wasm engine in a SharedWorker (dedicated Worker fallback) talking to the UI through `EngineClient`; local Ergo for dev.
3. [x] Engine connects through papo; network and buffer state; protocol types generated with ts-rs.
3a. [x] Design doc `15-selection-and-native-feel.md` (brief §2): selectable surfaces, copy-as-IRC-text, the context-menu hook, motion tokens, base CSS defaults and primitives (`selectable`, `Line`), and a Playwright native-feel audit (chrome not selectable, no I-beam or browser context menu on chrome, selection doesn't spill, no layout shift on font load) plus idle/hidden-tab waste checks. Task 4 and later UI tasks must pass the audit in CI.
3b. [x] Fix engine slice findings from manual testing and code review.
4. [x] Desktop shell: sidebar buffer list, single pane, Lounge and Lounge Night themes following the system.
4b. [x] Member list.
4c. [x] Member window fixes (per-view live ranges, bounded delta delivery, shell-correct virtualization, and scrolling performance).
5. [x] Message list (virtualised one-line timeline, read state, latest history, and membership runs).
5b. [x] Message list fixes (scrolling, logo, bottom anchor, real screenshots, and copy coverage).
5c. [x] Wrapped-message virtualization fixes (measured row heights, live-edge and prepend anchoring, and received history/live coverage).
6. [x] Composer with optimistic send (`Sent`-based confirmation).
6b. [x] Composer fixes (engine-owned navigation and completion, human errors, stable guarded drafts, and refreshed screenshots).
6c. [x] One `Command` table (derive macro producing `CommandSpec`s, from `docs/design/commands-catalog.md`, M2 subset), renames (`EngineRequest`, action registry), action registry fed by UI actions + engine `CommandSpec`s.
6d. [x] Composer suggestions popup for `/`, `@`, `#` (engine-backed, compact, and consistent on desktop and mobile).
6e. [x] Command policy fixes (runtime-owned parsing, aliases, completion and help; secret redaction; derived gating; inline confirmation in both shells; cached topic notices).
6f. [x] Suggestions polish (opaque surfaces, concise rows, deliberate ranking, focus retention, stable updates, and no layout shift).
7. [x] Mobile shell: chats list and pushed chat screen.
7b. [x] Mobile shell fixes (inline rows, compact previews, history, swipe cancellation, consistent times, DM previews, and routing/read tests).
7c. [x] Mobile members drawer.
7d. [ ] Mobile and PWA polish, iPhone 16 Pro as the reference device (Android first-class too): manifest, icons and iOS launch images, standalone display, status-bar colour per theme under the Dynamic Island (`theme-color` per light/dark, translucent iOS status bar), safe areas from `env()` only (Dynamic Island, home indicator, landscape), `100dvh` fixed root, composer above the keyboard on iOS and Android, no input zoom/double-tap zoom/rubber-band/pull-to-refresh/callouts on chrome, swipe-back not fighting Safari's edge swipe, Android back via the stack, Dynamic Type/font scaling, minimal app-shell service worker. Tested with Playwright WebKit (iPhone 16 Pro profile) and an Android profile; Luiz's phone is the final check once beta.weblounge.org exists.
7e. [x] Perf scenarios run several times and report the median (single runs quantise to whole frames and are noisy under throttling).
7f. [x] First paint and loading: inline splash (theme background, large tinted chair mark), metrics-matched font fallback, ≤200ms cross-fade, CI filmstrip test (no blank/white frames, no font shift; light/dark, Chromium+WebKit, slow network).
8. [ ] Production-shaped local Ergo profile and `wss://` TLS proxy are available through `nix run .#ergo-weblounge`; origin-refused connections now show a human error. The profile matches SASL-required registration, always-on, persistent channel and opt-out DM history, read markers, and the production command policy. Read-marker sync between independent browser contexts and paging through 1,000+ production-profile messages are covered. Remaining scenarios: WSS/SASL/autojoin, always-on channel and DM catch-up, channel and DM history across an Ergo restart, and the profile-level origin-refusal assertion. Redaction remains optional until client support exists. Testing against the real server waits for beta.weblounge.org (milestone 4).
8b. [ ] End-to-end perf scenarios through the engine and worker: cold/warm start, buffer switch, 2,000-message burst, reconnect, typing latency (doc 21 budgets).

## After milestone 2: dogfood first (Luiz, 2026-10-28)

Order: finish 6c and 6d, then 8, then the dogfood slice, then 7d/7f/8b, then beta.weblounge.org. Luiz dogfoods it and gives feedback; split view and the core shortcuts come after, informed by real use.

- **Dogfood slice** (minimal milestone 3):
  - [x] Keep joined-channel multiline history exact and chronologically ordered with papo
    `f0672c0`. Production-profile browser coverage sends Shift+Enter blank lines and bot split and
    multiline messages, then reconnects to assert one row, self authorship, member-line sender,
    and original server times. The post-open viewport stays pinned across a one-second frame trace;
    dogfood bug #46 no longer reproduces after the bump. The duplicate timestamp workaround is gone.
  - D1. [x] Load older history on scroll-up through an empty `CHATHISTORY BEFORE` page, with
    eviction-independent event cursors and exact ordering/deduplication across more than 1,000
    messages (scroll anchoring already exists).
  - [x] Requested history pages stay where they belong: papo `9ca82d9` consumes correlated
    CHATHISTORY responses instead of also emitting them as `Replay` events. The engine therefore
    accepts unrequested playback again, including when the server supports CHATHISTORY. A tab
    attaching to a running shared engine receives each buffer's retained rows.
  - [x] Pin papo `feaac6e` so registration and reconnect sends wait for numeric 001, guarded DMs
    wait for server-proven account state, and channel replies survive the own-JOIN race. Connection
    status and command gating already follow papo's post-001 `Connected` event; composer sends made
    during a failed reconnect now leave their optimistic row in an explicit failed state.
  - [x] Update papo to `d2c0db8`: live and replayed actor facts now share one projection, unknown
    bot/account facts remain distinct from proven negatives, browser-only endpoint rejection is
    human-readable, server-specific JOIN refusals finish without leaving a channel buffer, and
    post-registration SASL failures remain nonfatal warnings.
  - D2. [x] Rebuild the DM list from a 30-day `CHATHISTORY TARGETS` window on connect and
    reconnect, capped at 100 direct conversations and ordered by server-reported recent activity.
    Latest history hydrates desktop and mobile previews without disturbing older-page cursors.
  - D3. [x] Clean resume after reconnect: engine-owned channel and DM gap fill and `Lagged` resync; one
    engine-owned lifecycle; quiet desktop/mobile indicators; visible-only worker liveness and
    transparent respawn; ordered in-memory composer sends across network reconnects. Desktop and
    iPhone 16 Pro WebKit cover background/server loss, browser offline, worker termination, Ergo
    restart, hosted-token expiry, and preservation of the established shell, draft, and message
    viewport. The in-memory send queue cannot survive worker termination.
  - [x] Keep foreground reconnect probes wasm-safe and retain each ready buffer's newest msgid and
    server time outside papo's client. Normal and fresh hosted reconnects page channel and DM gaps
    through `CHATHISTORY AFTER`; a silently stranded browser socket recovers both opened
    conversations without a reload (#93).
  - [x] Keep foreground worker liveness probes behind the initial handshake. A slow cold Wasm and
    IndexedDB start now remains governed by the startup deadline, while a real worker failure
    repeats `hello` on its replacement without rejecting the page's pending start (#95).
  - [x] Scope local Ergo always-on state to connection-resilience scenarios, preserving both
    reconnect catch-up and isolated multi-nick engine coverage.
  - [x] Start the production E2E socket forwarder from the shared workspace source root.
  - [x] Run both browser derivations in a nested test network with loopback services and a
    non-routable online interface when the sandbox permits it, preserving real browser
    online/offline events locally while falling back cleanly on restricted CI runners.
  - [x] Omit channel mode prefixes from every transcript row. IRC history cannot preserve the
    sender's status at message time, so the message protocol carries no mode symbol and live and
    optimistic rows do not guess one. The Mode symbols setting remains scoped to the member list;
    local Ergo proves an operator keeps `@` there through an unprefixed send confirmation.
  - [x] Keep `/me` semantic through optimistic display, correlated echo confirmation, shared-tab
    delivery, and history replay. Confirmed wire bodies use papo's CTCP parser instead of exposing
    the raw `ACTION` framing; local Ergo covers channel and direct actions before and after reload.
  - [x] Keep engine buffer order deterministic: server first, channels by casemapped name without
    `#`/`&`, and direct messages by latest activity with a casemapped nick tiebreaker. Desktop and
    mobile consume the same engine order; shuffled joins remain stable across three reloads.
  - [x] Wait for the reloaded engine connection before buffer-order coverage conditionally rejoins
    channels, so partial startup hydration cannot send JOIN while the network is still registering.
  - [x] Wait for the cached chat list's atomic live replacement before buffer-order coverage
    replays shuffled JOINs, so a vanishing cached row cannot consume the click at reload.
  - [x] Generate home-screen, favicon, and maskable icons from the canonical chair artwork during
    the build. The self-hosted install manifest and Apple metadata ship in the hosted artifact;
    production validation covers image dimensions and Apple opacity, and the browser fetches every
    declared asset under the app's CSP.
  - [x] Generate light and dark iOS startup images for current iPhone and iPad viewport families
    from the inline splash's colors, chair, and geometry. Exact device, scale, orientation, and
    appearance media queries bridge the home-screen icon to the stationary splash.
  - [x] Precache the versioned web app shell, engine Wasm, fonts, and icons with a small same-origin
    service worker after the first interactive frame goes idle. iOS fetches only its matching
    startup image; deployment config stays network-first with offline fallback; API, OAuth,
    session-token, and WebSocket traffic bypasses the worker; updates activate on a later launch.
  - [x] Centralize platform adaptation behind one capability environment. Primary input selects the
    shell while the 760px breakpoint only changes desktop panel presentation; narrow desktop uses
    one mirrored overlay drawer without remounting conversation state. Safe-area and keyboard
    tokens cover iPhone portrait/landscape and Android gesture navigation, with a repository policy,
    native-feel geometry audit, and light/dark reference captures.
  - [x] Close engine bugs found in the papo API review: DM buffers own and release their MONITOR
    leases without history or channel traffic consuming slots; a full MONITOR list keeps the DM
    readable but disables unverified sends with a human reason; own-nick completion uses IRC
    casemapping.
  - [x] Size desktop timestamp columns from the active locale; never ellipsize times.
  - [x] Reset mobile back-swipe motion on cancellation, browser history, visibility, and interrupted transitions.
  - [x] Keep the mobile chat list mounted across back navigation without recreating rows on retained
    buffer updates or requesting history. Scroll restoration follows user input, ignores focus and
    visibility adjustments, and iOS document-pan correction never handles inner scrollers.
  - [x] Resubscribe desktop member windows when the active channel changes.
  - [x] Keep the mobile member drawer subscribed to its owning channel across list navigation,
    deep-link reloads, DMs, swipe-back, and retained-screen transitions (#77).
  - [x] Keep every touch text field at 16px or larger so focusing never zooms the page.
  - [x] Disable shell-level pinch and double-tap zoom while preserving root text scaling.
  - [x] Linkify safe message URLs and channel names on desktop and mobile.
  - [x] Keep a theme-correct loading splash until fonts and the engine snapshot are ready.
  - [x] Paint the themed splash from the inline head before blocking resources, keep its chair
    stationary through standalone safe-area discovery, and preload content-hashed Inter and engine
    Wasm assets. The mobile header chair is bundled, the worker prewarms during hosted discovery,
    and startup reveals channel and recent-DM previews only after their latest history settles or
    the fixed 400ms cap expires. Filmstrip, local-Ergo first-reveal, and stalled-history coverage
    protect the complete path.
  - [x] Center the standalone splash against its own full-screen `100lvh` box so WebKit's transient
    status-bar-short layout viewport cannot move the chair before the document-height workaround
    settles; WebKit coverage also matches the complete chair rect to the generated launch image.
  - [x] Keep the startup font and chair assets Vite-managed in development and production, with
    content hashes in production and working dev-server URLs.
  - [x] Start mobile push-motion measurement after the startup splash has fully left, so the
    hydration gate cannot consume the recorder's pre-action frame window in CI.
  - [x] Compare sampled mobile transition curve bounds at device-pixel precision, so fractional
    compositor geometry cannot report a sub-pixel curve overshoot as a visible jump.
  - [x] Measure mobile transition samples on the CSS transition's own timeline, so WebKit's
    backdated start under load cannot make a correct compositor step appear to overshoot its curve.
  - [x] Compare inline splash layouts at device-pixel precision so equivalent painted chair bounds
    cannot fail on browser layout-float noise.
  - [x] Compare offline-hint conversation widths at device-pixel precision while still catching
    visible mobile column growth.
  - [x] Keep touch WebKit navigation replace-only in Safari tabs and standalone PWAs while Android retains a platform Back stack.
  - [x] Show an explicit Sign in again action when a hosted OAuth callback is missing state, has
    mismatched state, or reaches an expired authorization code instead of leaving a splash stalled.
  - [x] Keep composer suggestions mounted, locally narrowed, and keyed while engine updates are in flight.
  - [x] Submit exact composer completions on Enter and keep shell sizing CSP-safe.
  - [x] Let the desktop conversation reclaim the full width of collapsed side panels.
  - [x] Dim every overlay drawer with a theme-owned scrim in light and dark mode.
  - [x] Keep production consoles clean through desktop and mobile load, navigation, scrolling,
    sending, and member-list flows in Chromium, Firefox, and WebKit. Wasm initializes through
    the object API, and virtualizer offset and resize delivery avoid browser diagnostics.
  - [x] Keep live-edge publication out of native scroll handlers so Firefox async panning never
    observes app-owned transcript geometry writes. Logical scroll state remains immediate for
    arrivals while unread, row, spacer, sentinel, and clip updates coalesce into the next frame.
  - [x] Fill the dimmed logo and title with one real-colour connection band while a cached chat
    list hydrates, then finish the current cycle and one final filling pass when the complete live
    list replaces the cache. Reduced motion stays static; connected and hidden states do no work.
  - [x] Reuse that connection fill on the active desktop and mobile conversation title while its
    engine-owned buffer sync is pending. Initial history, reconnect catch-up, cached resolution,
    interruption, reduced motion, hidden pages, and the shared final pass follow one presentation
    controller without UI timers.
  - [x] Keep shared connection-fill geometry component-owned: brand titles retain the logo offset
    for one continuous band, while standalone conversation titles use width-relative endpoints.
  - [x] Render connection fills in Firefox with standard mask and background positioning instead
    of registered custom-property interpolation; strict Chromium, Firefox, and WebKit frame checks
    cover brand and conversation-title sweeps, final fill, visibility pausing, and reduced motion.
  - [x] Keep conversation-title progress to the shared moving shimmer band, then crossfade directly
    to the normal title when sync completes. Only the brand uses the sweep-then-fill mode (#99).
  - [x] Keep brand and conversation-title progress active while the browser is offline, then let
    the brand finish its fill and the title crossfade after reconnect.
  - [x] Sync read markers through papo on restore, live remote advances, and a 500ms foreground
    live-edge dwell. DMs count every peer message as a mention; unread-only rows keep the subtle
    dot while mentions use the accent count badge on both shells. Cross-context coverage targets
    the message list before invoking its End shortcut, independent of composer autofocus timing.
  - [x] Resolve an opened cached DM even when it has no fresh traffic: pre-registration history
    requests resume after connection, snapshot-only unread state yields to server history and the
    read marker, neither shell renders a transcript-covering mark-read control, and normal
    live-edge reads record locally while offline before syncing on reconnect (#90).
  - [x] Share axis-locked pan handling between mobile Back and the drag-to-close members drawer.
  - [x] Animate overlay drawers, scrims, and shadows as one progress-linked entrance and exit.
  - [x] Present an overlay drawer's fully off-screen closing endpoint before unmounting it, so
    WebKit cannot remove the panel on its penultimate composited frame.
  - [x] Start browser-Back drawer motion sampling only after `popstate` has put the drawer into its
    closing phase, excluding pre-navigation frames with the opening transition token.
  - [x] Open channel members with a protected mid-screen pan while keeping browser-edge and history gestures platform-owned.
  - [x] Apply the bottom safe inset only at the active bottom surface; root lists scroll beneath it and composer padding takes the larger of its normal spacing and the inset.
  - [x] Wait for safe-bottom changes to resize the transcript before asserting its live-edge
    correction, so stale pre-layout geometry cannot satisfy the keyboard-motion test.
  - [x] Remove home-indicator composer space while the software keyboard is open, following the keyboard motion without losing the live edge.
  - [x] Fill the iOS standalone layout viewport when `visualViewport` is shorter without a
    keyboard. Only a measured inset above 120px shrinks the mobile shell, preserving keyboard
    motion, effective safe-bottom handling, and live-edge pinning.
  - [x] Fix `#root` to the platform-owned app geometry: add back the iOS standalone status-bar
    shortfall of the layout viewport, and size to and offset by the visual viewport while the
    keyboard is open so iOS's pan cannot lift the composer or scroll the page (#53, awaiting device).
  - [x] Replace the status-bar shortfall with WebKit's own full-screen viewport (standalone `html`
    at least screen tall), undo iOS keyboard pans instead of following them, re-measure on the
    frames after viewport events, and add the `?debug=viewport` overlay (awaiting device).
  - [x] Keep late iOS keyboard geometry polling bounded around every keyboard-field focus and
    foreground resume, stopping as soon as the expected state settles. Pointerless, accessory-arrow,
    resumed, and pointer-activated focus retain the full one-second iOS bound independent of frame
    delivery; idle and hidden audits wait for the exposed watch state to settle before measuring.
    Focused measured-open reality still wins stale closed rollbacks and diagnostics identify the
    focus source and rollback cause.
  - [x] Defer closed rollbacks while a keyboard field remains focused, preserving the bounded watch
    for iOS's not-yet-reported shrink. Composer padding, borders, input, and Send-area pointers now
    arm that watch; touch tracking covers the painted composer and diagnostics label the landing.
  - [x] Prevent iOS composer taps and keyboard-open drags from panning the document while leaving
    composer swipes and long-presses gesture-owned; never publish a stale visual-viewport top, and
    re-anchor the live-edge transcript with the app-height change before paint (#69 and #70,
    awaiting on-device motion confirmation).
  - [x] Keep the tapped composer outside WebKit's delayed reveal until measured keyboard geometry,
    cache open heights per orientation, and own open/close motion with platform-matched transform
    curves on the transcript/composer surface. `/debug keyboard` records a copyable frame trace;
    WebKit coverage proves monotonic motion through late geometry retargets by clearing canceled
    compositor transforms, a fixed root, and an adjacent live-edge transcript
    (#69 follow-up, awaiting on-device motion confirmation). The mobile shell clips instead of
    hiding overflow so WebKit's focus reveal cannot scroll it under the keyboard motion. Keyboard
    traces ignore focus leaving unrelated mobile chrome, so a late push transition cannot replace
    the tap capture. Opening and closing now layer the measured iOS Messages spring over the
    one-step geometry commit: the transcript follows opening but snaps closed, delayed closes
    reverse after two unchanged frames, and reduced motion or the platform kill switch stays
    immediate.
  - [x] Keep the transcript's touch-action boundary vertical so WebKit cannot cancel an in-app
    edge swipe while preserving long-press message selection.
  - [x] Synchronize desktop buffer routes in Firefox and restore the addressed channel on reload.
  - [x] Make the reload journey wait for the selected channel's coalesced chat-list snapshot before
    navigating, so Firefox SharedWorker teardown cannot race the state needed for restoration.
  - [x] Prove a cache-free reload against the production-shaped always-on Ergo restores the URL
    selection when the fresh engine receives the channel's live membership.
  - [x] Keep joined-buffer snapshots from overriding committed desktop selection before command
    focus arrives.
  - [x] Keep unresolved buffer routes above provisional startup fallbacks while explicit engine
    focus and user navigation remain authoritative.
  - [x] Present connection state once per shell: the brand mark carries transient progress,
    actionable failures use one strip, and queued sends appear only as pending transcript rows;
    composers add no connection copy or width-changing state.
  - [x] Restore a versioned engine-owned chat-list snapshot from the web Cache store before live
    synchronization. Cached rows navigate, queue identity-safe sends, and defer explicit read
    intent; the first complete online list replaces them wholesale and preserves vanished routes
    as unavailable without retargeting queued work. Row activity preserves mobile timestamps and
    recent-DM order without a visible change at the cached-to-live swap. The Vite dev E2E harness
    uses its own port-correct debug endpoint, so the same startup swap runs in both build modes.
  - [x] Keep desktop sidebar rows keyed by stable buffer identity across the cached-to-live list
    replacement, so a press that spans the swap still opens its buffer (#103).
  - [x] Show the pointer cursor for clickable URL and channel tokens in messages.
  - [x] Keep composer suggestions mounted while Backspace shrinks a pending engine query.
  - [x] Apply engine-owned nick addressing to explicit Tab completion and preserve it while cycling.
  - [x] Animate mobile button, keyboard, and Android Back through the same pop transition while swipe completion remains gesture-owned.
  - [x] Keep the chats list still while a pushed chat slides over it on push, pop, and swipe-back;
    a released swipe continues from the finger to closed or back open with velocity-sized timing
    (#59, awaiting Luiz's on-device check). Motion coverage verifies the computed token
    configuration, monotonic movement, transition lifecycle and endpoints, and elapsed-time curve
    bounds without assuming a runner frame rate or compositor sample availability.
  - [x] Give tap-Back and released swipe-back one 280ms pop speed and curve. Swipe settlement scales
    by remaining distance, with release velocity allowed only to shorten it (#61, awaiting Luiz's
    on-device check).
  - [x] Close the narrow-desktop member panel through the shared drawer exit motion.
  - [x] Extend transcript mention, hover, and selected-row surfaces edge to edge without moving their content.
  - [x] Keep the desktop and mobile full-bleed highlight browser assertions scoped to the active
    transcript and retry-safe across virtual-row replacement.
  - [x] Keep every incoming DM in the mention badge count without highlighting ordinary DM rows;
    transcript highlights now follow the engine's nick-word rule independently (#62, awaiting
    Luiz's on-device check).
  - [x] Toggle the remembered viewport diagnostics overlay from installed apps with the hidden
    `/debug viewport` and `/debug off` UI commands.
  - [x] Render exact channel sigils and bare DM nicks in one aligned desktop sidebar name column,
    without separate `#` or `@` icons (#63).
  - [x] Scale mobile chat avatar glyphs with list density and colour DM initials with the engine's
    stable nick palette index (#64).
  - [x] Preserve valid hosted buffer deep links through OAuth callbacks and plain reloads on desktop
    and mobile (#65).
  - [x] Keep newly opened conversations at the live edge through delayed history, stale offset
    delivery, and row remeasurement; preserve touch-pan intent through native pointer cancellation;
    and request mobile history only once per buffer (#66).
  - [x] Drive transcript scroll-away journeys with user-owned wheel input so live-edge coverage
    follows the same intent boundary as the app.
  - [x] Keep iOS swipe-back claimed through diagonal finger drift with the shared non-passive
    touch policy; use a 0.25px/ms release threshold and a claim-relative origin, allow full-screen
    starts and mid-return retries, and expose gesture decisions through `/debug gestures` (#71,
    awaiting Luiz's on-device confirmation).
  - [x] Align desktop channel sigils and member mode prefixes in content-sized columns, with bare
    names sharing one left edge and normal in-word, theme-independent spacing (#68).
  - [x] Keep resilience scroll-preservation journeys between both transcript edges with one
    user-owned wheel input, and assert the visual row anchor across reconnects.
  - [x] Measure reconnect scroll preservation from a fully visible message row, ignoring a row
    whose box barely intersects the transcript while its text remains clipped, then return to the
    live edge before asserting later traffic.
  - [x] Open direct messages from transcript authors and known nick mentions without making the
    own nick or server-buffer text interactive. Desktop mouse and keyboard activation restores
    composer focus; mobile taps preserve the closed keyboard and nickname-originated swipes keep
    Back gesture ownership.
  - [x] Keep claimed mobile Back and member-drawer pans moving through WebKit's bubbling implicit
    capture-loss event without transferring pointer capture away from the touched child (#73).
  - [x] Let a past-halfway mobile pan commit through iOS's tiny lift-off rollback while a deliberate
    backward flick still cancels (#73).
  - [x] Start full-width mobile Back swipes on ordinary selectable message text while yielding to
    an active text selection, fields, and horizontal child scrollers (#73).
  - [x] Preserve the lost-pointer-capture target's tag and data-attribute name in `/debug gestures`
    without exposing attribute values or message content (#73).
  - [x] Keep long debug-overlay readings inside the mobile viewport by wrapping them within the
    available inline width (#73).
  - [x] Preserve failed Playwright traces and print bounded action timelines and error contexts
    from both Nix e2e checks before their sandboxes disappear.
  - [x] Name every bounded IRC bot wait and phase the long mobile-shell journey so a timeout
    identifies both the external event and the active user flow.
    user-owned wheel input, and preserve the visual row anchor across reconnects and late
    font-driven virtualizer remeasurement. Leaving the live edge freezes the unread line where the
    reader sees it, so the virtualizer never writes scroll over the reader's wheel scroll.
  - [x] Keep composer typeahead taps focused and motionless while the software keyboard stays open;
    defer the closed layout until focus remains outside keyboard fields for a frame, and cancel a
    false close when a keyboard field refocuses (#75, awaiting Luiz's on-device confirmation).
  - [x] Remove app-owned keyboard animation after on-device frame analysis found whole-app slides,
    desktop-grid clone overlays, clipping, and late composer motion. Open now applies cached or
    first-measured geometry in one step; close applies the final layout one frame after focusout.
    The transcript anchors before paint, the document workaround follows only `data-keyboard`, and
    swipe-back still reveals the full chat list without a composer fill (#74 and #76, awaiting
    Luiz's on-device confirmation).
  - [x] Commit cached keyboard geometry only after a composer tap actually focuses, roll cancelled
    taps and drags back by the next frame, and reconcile warm opens to stable measured viewport
    geometry while refreshing the orientation cache. `/debug keyboard` identifies cached,
    measured, and rollback commits and traces composer touch start/end/cancel, tap classification,
    focusin, and post-focus active state (beta feedback on `40ee783`, awaiting on-device
    confirmation).
  - [x] Let native keyboard focus recover from a rejected composer tap: focused-field ownership
    survives the closed-layout rollback, and the first measured open viewport commits its exact
    height for that owner. Composer tap slop is axis-bounded so ordinary diagonal jitter remains a
    tap, and rejected interactions include their movement, duration, or touch-state reason in
    `/debug keyboard`. Warm-cycle coverage opens the keyboard, sends the debug command without
    losing focus, follows the iPhone accessory Done blur through close, and taps open again without
    retaining tracker, rollback, expected-state, or cached-height interference (beta feedback on
    `57531c6`, awaiting on-device confirmation).
  - [x] Preserve prototype-backed browser touch coordinates and identifiers when classifying
    composer taps, and report both identifiers for a changed touch. Keyboard rollback callbacks
    now cancel on focus or measured-open geometry and otherwise reconcile live field ownership
    with the visual viewport, so stale callbacks cannot close an open keyboard layout (beta
    feedback on `cc1a339`, awaiting on-device confirmation).
  - [x] Route global keyboard geometry only to the surface owning the focused field. The mobile
    member drawer follows measured keyboard inset while the scrimmed chat retains its root height,
    safe-area padding, composer position, transcript offset, and visible row; owner-scoped geometry
    events no longer re-anchor unrelated message lists (#78, awaiting on-device confirmation).
    Luiz's on-device confirmation). Pixel coverage samples a visible chat row directly because the
    closed composer no longer defines a lower-row region.
  - [x] Anchor transcript rows when the composer grows or shrinks. The live edge follows the
    composer boundary before the next frame while a scrolled-up row keeps its screen position;
    desktop and mobile cover one-to-three-line growth, deletion, and send clearing (#80).
  - [x] Keep capped phone composer lines inside equal block padding and preserve the caret line
    through autosize and WebKit's deferred native reveal. Chromium and mobile WebKit verify the
    final painted geometry after keyboard-entered multiline input.
  - [x] Keep live transcripts pinned through viewport height, width, and row-measurement changes
    while preserving the visible anchor after the reader scrolls away.
  - [x] Re-pin a root-owned live transcript synchronously on every app-geometry commit, after
    reconciling its viewport rectangle and before the keyboard transform animates the row layer.
  - [x] Size the transcript motion clip to the full virtual content height while retaining at
    least the viewport height for short channels. Desktop and mobile browser coverage hit-tests
    painted rows and checks screenshot variance at the live edge, midpoint, and top; composer and
    keyboard-motion final states carry the same paint invariant.
  - [x] Recheck the bounded keyboard watch and keyboard-motion transcript overlap at low host load.
    The full iPhone WebKit mobile-input suite passes 21/21, including twelve slow frames before a
    silent viewport step and every cold/warm motion frame; native-feel and composer-anchor coverage
    remains green, so neither prior high-load failure warrants an app or test change.
  - [x] Keep the experimental keyboard animation disabled by default while making its next device
    trial frame-complete: opening uses full-screen, hit-testable transcript and composer surfaces;
    opening and closing share commit-frame clocks without backdating; closing preserves the focused
    composer origin and one pinned transcript frame. A browser timeline removed the redundant
    post-`willCommit` layout-height read while retaining the synchronous live-edge pin; frame-by-frame
    WebKit coverage protects pixels, hit targets, clock lead, and close anchoring (awaiting a new
    on-device video before re-enabling).
  - [x] Keep the disabled keyboard-motion experiment disabled in the E2E harness too. Motion-specific
    journeys opt in explicitly; default WebKit coverage proves viewport commits never mount a
    keyboard snapshot that could intercept unrelated taps (#104).
  - [x] Update papo to `0070f15`: typed IRC names now select display spelling or folded storage
    keys explicitly. DM storage uses the folded account when known and the folded nick otherwise,
    preserving one buffer, draft, read position, and closed-buffer record through account discovery;
    connection-local `DirectRef` values are used only as live send handles and refreshed after reconnect.
  - [x] Update papo to `e774925` and replace account-keyed DMs with one thread per folded nick plus
    an independently persisted account `PeerKey` pin. Incoming and outgoing identity checks now
    upgrade matching pins, block mismatches without sending, mark unverified rows, and offer Trust
    new identity or a read-only Not now state in both shells. Legacy account draft keys and schema-2
    chat-list rows migrate to nick threads without inventing pins; two nicks on one account remain
    separate, and verified rename continuity adds a note without merging their histories. The
    identity decision stays a compact strip above the full-height scrollable transcript.
  - [x] Update papo to `3508be1` and map bounded-state request failures to product outcomes. Join
    limits use the shared human notice across explicit and automatic paths; read-marker limits log
    while preserving local read state; list-mode limits append a channel notice; metadata and
    bouncer limits stay diagnostic unless a person initiated the request.
  - [x] Bake the Nix revision and UTC source timestamp into production builds, with `dev` in the
    development server. `/version`, every `/debug` overlay section, and `window.weblounge.version`
    expose the same line; `/version` also reports a waiting service-worker update.
  - [x] Show the total unread count for every unread channel and DM in both shells. Unread-only
    badges use the accent pair; any mention, including every unread DM, switches the same count to
    the accessible red mention treatment. Versioned chat-list snapshots preserve both engine
    counters so cached launch rows do not regress to dots or mention-only counts.
  - [x] Keep outgoing and underlying mobile transition screens painted for motion but inert and
    hidden from the accessibility tree, leaving only the active screen's controls exposed.
  - [x] Keep the unread divider out of focused live-edge arrivals and every own message, including
    other-device actions. Own committed rows advance local and server read state; divider placement
    compares the projected marker timestamp with chronological message times, including a top
    divider when the known marker predates the loaded window and no divider when no marker is known.
  - [x] Remove the redundant "Following #channel" chip from desktop and mobile member lists while
    retaining the channel in each panel's accessible name (#86).
  - [x] Keep the 500ms read dwell tied to the visible buffer's unread count and newest committed
    message, so traffic elsewhere cannot starve desktop or mobile marker advancement. Mobile
    Chromium and WebKit return through both Back and swipe without restoring the unread badge (#88).
  - [x] Center mobile chat-list unread badges against the full row in preview and compact densities,
    including truncated names and one- through three-digit mention counts (#89).
  - [x] Make the mobile badge geometry journey guarantee title truncation with a maximum-length,
    wide-glyph nickname instead of depending on browser font metrics.
  - [x] Start from the last validated public deployment configuration and revalidate it in the
    background, while keeping session tokens one-shot and uncached. Hosted profiles restore the
    engine-owned chat-list snapshot before credential acquisition completes; cold reachability
    failures stay on the stationary inline splash with Retry plus online/visibility recovery, and
    only invalid configuration is reported as misconfigured (#87).
  - [x] Remove a channel buffer after a confirmed own PART from any session, preserving in-flight
    sends and navigating away in both shells. Keep own-KICK buffers read-only with their reason and
    an explicit Rejoin action; typed 403/442 refusals now name the affected channel (#85).
  - [x] Give local transcript notices typed topic or neutral-info semantics. Cached topics retain
    their setter and server time, while `/version`, verified DM renames, and list-full events render
    as plain muted rows without a topic label or synthetic setter (#92).
- **Push notifications (design 23):**
  - [x] Ship relay slice 1 as a flake package: concierge-authenticated Web Push devices,
    VAPID-pinned probing and active routes, opaque RFC 8291 forwarding, dead-target cleanup,
    body limits, push-service SSRF defenses, SQLite state and `/healthz`, covered through fake
    concierge and push-service integration tests.
  - [x] Close the relay deployment security review: disable proxy discovery, exercise the real
    pinned no-redirect TLS transport, constrain IPv4/IPv6 and transition addresses, bound upstream
    waits and stored registrations, enforce VAPID/TTL lifetimes, redact credentials, distinguish
    delivery failures, and cover authorization, malformed JWT, body-limit, deletion, DNS-rebinding
    and concierge-outage negatives. Edge endpoints, schema versioning, WAL, private state modes,
    pinned-client reuse and secret-free delivery tracing are included.
  - [x] Scope Tokio server features to the push relay so workspace feature inheritance cannot pull
    `mio` networking into the browser engine's `wasm32-unknown-unknown` build.
  - [x] Give the relay's browser-facing device and route APIs an exact, configurable CORS origin
    allowlist while keeping the server-to-server push ingress outside the CORS boundary.
  - [x] Try every validated push-service address within one delivery deadline, preferring IPv4 so
    the IPv4-only relay host can fall back from unusable AAAA answers.
  - [x] Wire page-owned relay routes through the engine to IRC Web Push: classify missing
    capability, account and VAPID prerequisites; expose typed registration outcomes; refresh on
    reconnect; replace routes after a VAPID change; and unregister on explicit removal or hosted
    sign-out. Exercise Ergo's real success, persistence-warning and refusal replies over the wire.
  - [x] Add the page-to-relay client slice: strictly validated optional deployment config; a
    granted-permission browser subscription pinned to the relay VAPID key; one cross-tab,
    engine-durable relay device; per-network non-extractable route keys in IndexedDB; probing route
    activation only after engine `Registered`; reconnect and VAPID-rotation synchronization; typed
    404 recreation and 401 reauthorization; and route cleanup on failure, unregister and hosted
    sign-out. Unit tests cover config, relay calls, subscription and state synchronization;
    Chromium covers the built and development page through a fake relay to the engine boundary.
    The real local-Ergo probe still waits for the design's TEST-NET/TLS test seam.
  - [x] Keep browser IndexedDB fixtures on the engine's generated database name, schema version,
    and store set. One shared Playwright helper upgrades the test database exactly like the engine,
    so future schema bumps cannot strand startup, routing, or cached-history journeys on an old
    hard-coded version.
  - [x] Deliver encrypted pushes in the classic service worker: RFC 8291 WebCrypto decryption,
    `papo-proto` parsing through a 46 KiB precached Wasm helper, one routed notification or generic
    fallback, Cache-space message handoff, and warm/cold notification routing. Full Chromium drives
    real encrypted CDP delivery; local Ergo proves an offline cold row appears before IRC and its
    later history copy reconciles the provisional row in place.
  - [x] Preserve sender accounts from decrypted push lines through Cache storage and engine restore.
    Restored DMs stay visibly normal but provisional until live or history delivers the same
    `msgid`; that authoritative copy replaces sender identity and verification metadata without a
    duplicate row, while real identity disagreements remain visible (#101).
  - [x] Clear local unread state when a restored push is read, but keep it out of MARKREAD until
    live delivery or history verifies that exact row's server msgid and time. Unrelated traffic
    stays unread and cannot consume or advance the deferred marker; permanent server refusals stop
    immediately, while transient failures retry five times with capped backoff. Distinct failures
    remain in `/debug` and the console without a user-facing toast (#105).
  - [x] Open the engine database from the push worker only at the generated current schema, abort
    instead of creating or upgrading it, and close each Cache write promptly and on version change.
    A push delivered on a fresh origin no longer blocks engine Settings or Durable storage (#95).
  - [x] Make the decrypt-failure browser journey corrupt significant payload bits deterministically,
    so random base64url tail padding cannot leave the encrypted envelope unchanged.
  - [x] Keep hosted startup coverage deterministic: cached-chat readiness is independent of pushed
    rows, while a seeded pushed row is restored and signals readiness in the same `PrepareHosted`
    output before credentials or a connection exist.
  - [x] Keep app-icon badges synchronized with engine-owned unread DMs and mentions while a page is
    open, on launch and whenever it returns to the foreground, then increment the same persisted
    counter for each worker-shown notification. Serialize engine snapshots so the latest read-marker
    state wins. Hold account-wide delivery behind per-tab visible-and-focused leases; renewals
    discard ciphertext already read, while last-tab beacon release or expiry delivers it without
    hidden-page timers.
  - [x] Offer the one-time notification permission prompt above desktop and mobile chat lists only
    on supported, configured platforms (installed home-screen mode on iOS). Request permission
    directly from the tap, enter the existing relay route flow on grant, hide on denial, and keep
    explicit dismissal in the engine-owned device Settings space across reloads.
  - [x] Recover installed clients from stale shells: use network-first navigations with bounded
    offline fallback, activate complete workers immediately with splash/hidden-only reloads, retain
    the previous build's assets during handoff, ignore and diagnose future config fields, publish a
    revalidated push block live, and show notification setup when its dismissal read fails or
    stalls. Expose every prompt visibility condition in `/debug`, with fresh-profile Firefox and
    Chromium coverage for the configured-push path. A fading splash no longer authorizes an
    interactive-page reload, and production push and mobile-input journeys wait for the worker's
    active controller before exercising delivery or the first shell interaction. Keyboard
    diagnostics stay click-through until their first trace frame so the expanded overlay cannot
    cover the mobile chat that starts one.
  - [x] Prove Firefox offline launch against a real origin outage. Playwright's Firefox offline
    override can satisfy reload from the ordinary HTTP cache instead of exercising the worker's
    Cache Storage fallback; the outage-backed shell and stale-shell checks now run in Firefox CI.
  - [x] Retire stale push routes without discarding their decryption keys, retry relay cleanup on
    launch, unregister replaced endpoints at the home, and keep route identity independent of the
    engine's per-run network handles. Push parser loads recover after cache failures; worker tests
    cover Ergo message, control and unknown-route shapes, and the payload fixture matches Ergo's
    510-byte length-limited line.
  - [x] Recover a dead relay route after Ergo refuses its registration: unregister the endpoint at
    the home before relay deletion, create and register one fresh probing route, and bound repeated
    replacement until reconnect or relaunch. `/debug` retains the typed refusal and page-side
    reason during recovery; the pinned previous-build upgrade keeps its active route and keys.
    The generic worker notification title is injected from the shared strings table at build time,
    keeping the production service worker a standalone classic script.
  - [x] Make a stalled push path diagnosable from both ends. The relay records redacted info-level
    device, route, lease, inbound disposition, and upstream-status events for journald, with only
    eight-character identifiers and no accounts, nicks, IPs, endpoints, credentials, or ciphertext.
    `/debug push`
    combines every prompt-visibility input with each network's typed engine outcome, page-known
    relay route state, route prefix, and last relay error; the common debug header carries the same
    per-network summary. Ergo's registration-probe failure is covered as typed
    `Failed(invalid_parameters)` through the wire and browser view.
  - [x] Apply push-service-specific urgency policy while preserving registration probing: Apple
    and Chromium services pass only high, while Mozilla also passes normal for silent `MARKREAD`;
    all lower priorities return 201 without forwarding. Production's Ergo 2.19.1 package already
    backports commit `9975d8d`, so normal-urgency maintenance controls are dropped for Apple and
    Chromium and forwarded to Mozilla. Worker correctness remains independent of the filter for a
    different or unpatched home. Record urgency outcomes in privacy-safe tracing (#100).
  - [x] Reconcile notifications read elsewhere: workers that receive `MARKREAD` persist its
    timestamp, close only notifications from that conversation at or before the marker, and
    recompute per-conversation badge state without showing a control notification. Maintenance
    `PING` repeats the bounded cleanup; visible pushes never run cleanup themselves. This branch is
    independent of urgency for any delivered or misclassified control. Page open/read/foreground
    updates apply the same marker comparison and correct stale Apple badges after intentionally
    dropped controls from engine counts. Parsed
    visible pushes call `showNotification` before message handoff or badge persistence, with route
    lookup bounded and a generic presentation deadline. Firefox and Chromium browser journeys prove
    `MARKREAD` itself stays silent while closing the covered DM notification and lowering its badge;
    WebKit covers foreground recovery. Its user-visible-only revocation/fallback risk is limited to
    a different home that misclassifies a control as high urgency.
  - [x] Cover the unmocked local-Ergo → relay → push-service → worker delivery journey, including
    the pinned previous build, route/subscription convergence, real encrypted DM and mention
    payloads, Apple MARKREAD filtering, multiple tabs and devices, missing keys, and refusal
    recovery. The isolated relay test feature trusts only the fixture CA and TEST-NET target;
    feature isolation checks keep the production binary identical with the feature disabled.
    Chromium, Firefox, and WebKit now cover provider-specific controls, Apple badge convergence,
    and blocked worker storage against the production-equivalent urgency-patched Ergo. The
    blocked-storage fallback presents at its receipt-anchored deadline and retries a failed browser
    presentation while the push stays alive. The upgrade journey waits for the replacement worker
    to control the page before exercising current-worker push storage.
  - [ ] Add rate limits and engine/platform stable network identity.
- **Polish pass before beta:** screen by screen (desktop and mobile, light and dark) against the prototype source: spacing, button styles, typography, time formats, badges, icons, everything in `docs/polish-notes.md`, and the desktop focus policy from doc 15 with Playwright tests. Before/after screenshots for every fix. (The mobile focus rules and keyboard behaviour belong to 7d.)
  - [x] Apply the desktop focus policy after navigation, transient surfaces, sends, and member DMs; route printable chrome keys to the composer without taking navigation keys, dialog input, or text selection.
  - [x] Keep the initial splash visible through hosted OAuth exchange and engine connection; reveal only the ready shell or a human error, without an intermediate sign-in screen.
  - [x] Keep the startup Retry action readable in both themes by using the established accent
    foreground/background token pair at WCAG AA contrast (#96).
  - [x] Make startup and render failures retryable in place; standalone retries create a fresh worker and engine, while hosted retries restart authorization.
  - [x] Ellipsize long desktop message nicks within their fixed column without reserving a transcript mode-symbol slot.
  - [x] Give distinct nickname-link browser fixtures distinct accounts so durable DM identity does not merge their conversations.
  - [x] Make the WebKit reconnect scroll setup use the measured midpoint between the edges and
    verify it across painted frames without depending on the browser's intermittent `scrollend`.
  - [x] Keep the opening-keyboard transcript snapshot through one settled paint before revealing
    the resized virtual rows, so measurement delivery cannot expose an overlapping final frame.
  - [x] Centralize every app-owned user-facing message in one typed, interpolation-ready strings
    table. Rust engine literals and app call sites are checked against it, missing runtime keys
    render visibly instead of falling back, and production TSX rejects hard-coded copy.
- **Milestone 4 at beta.weblounge.org:**
  - B1. [x] Hosted-mode build configuration and the concierge OAuth handover (design 03).
  - B1b. [x] Hosted sign-in hardening: explicit production config, redacted request secrets,
    immediate callback cleanup, and issuer-origin endpoint validation.
  - B1c. [x] Match beta's strict CSP in dev and built-app browser tests. Startup styles, brand
    images, fonts, workers, and Wasm are same-origin files; startup and console journeys reject
    policy violations in Chromium, Firefox, and WebKit.
  - B1d. [x] Exchange the member cookie for an attempt-scoped IRC token before hosted startup and
    every reconnect. Login-required and missing-endpoint responses fall back to PKCE; rate limits
    and network failures remain retryable without reusing a bearer token.
  - B1e. [x] Keep hosted token fetches callable in WebKit windows and workers. Signed-out members
    promptly enter PKCE, signed-in members reach `#lounge` on-origin, transient failures back off
    behind a visible retry state, and invalid responses or a bounded startup stall stay human.
    Production worker URLs and the offline precache contain JavaScript only, never TypeScript. The
    anonymous startup font preload precedes the stylesheet; mobile WebKit coverage verifies the
    loaded face without depending on its delayed preload diagnostic.
  - B1f. [x] Start hosted deployment and member-session discovery during window bootstrap, in
    parallel with engine prewarm. A `401 login_required` reaches PKCE without waiting for a stalled
    worker or Wasm; Chromium at 6x CPU and WebKit cover the two worker kinds, while later 401s
    remain immediate after rate-limit and network failures.
  - B1g. [x] Keep every member-session token request in a live page, including reconnect refreshes;
    workers only route token demand and retain a visible failed network when no page is available.
    Network and TLS failures expose Retry, then enter PKCE after three seconds. Chromium and WebKit
    abort a fresh session request at the network layer and verify the bounded redirect.
  - B1h. [x] Exercise the signed-out redirect against stalled real worker assets in both Vite
    development and production builds without relying on production-only hashed URLs.
  - B1i. [x] Surface invalid, missing, and unavailable deployment configuration with the exact bad
    field on the retryable startup error and in one operator console error. Hosted configuration,
    discovery, session-token acquisition, and engine startup now have bounded visible failures in
    development and production.
  - B1j. [x] Keep signed-out redirect timing report-only on shared CI runners. The functional gate
    still holds the real worker asset through the redirect and proves that Wasm never starts.
  - B1k. [x] Drive the three-second transient member-session fallback with Playwright's clock,
    proving PKCE authorization starts on the product timer and not before. Other hosted startup
    durations remain report-only diagnostics instead of shared-runner functional gates.
  - B2. [ ] NixOS deployment changes prepared in `~/weblounge` as a branch for Luiz to review: the static site at beta.weblounge.org and `https://beta.weblounge.org` in Ergo's `allowed-origins`. Never pushed or deployed by agents.
- **Update safety (2026-11-04).** A deploy left clients stuck on old builds: the service worker
  served a cached shell, new workers never activated, and the old strict config decoder rejected
  the new `push` field. The immediate fixes (fresh navigations, activation at launch,
  forward-compatible config) are in the stale-shell branch. Follow-ups:
  - U1. [x] An upgrade test in CI. Install the previously deployed build with its service worker
    (a flake input pinned to the last deployed SHA, served from Cachix), then serve the current
    build. The client must move to it without closing tabs, and the previous build must start with
    the current config.json.
    Last bumped to `765deae` on 2026-11-17.
  - U2. [x] A "Reset app" action on the startup error screen, shown only after repeated startup
    failures (two consecutive Retries). It clears the cached shell and service worker and reloads,
    keeping sign-in where possible. Its production test drives invalid configuration through the
    real server path in service-worker-controlled Chromium and WebKit profiles.
  - U3. [ ] A post-deploy upgrade check in weblounge's deploy smoke tests (owned by
    weblounge-server). Load beta with the previous build installed and assert the new build takes
    over and reaches the sign-in step. No account and no user data are needed.
  - U4. [x] A server-side emergency switch in hosted config.json: `client.min_build` orders builds
    by their compiled source timestamp and safely navigates an older tab once, while a changed
    device-local `client.reset_token` reuses Reset app cleanup once before a network-first reload.
    Fresh startup and live revalidation both apply it under the splash or after the page hides, so
    active typing and drafts survive. It only reaches builds that understand it, and it is
    hosted-deployment only; native apps and other networks need their own update paths. Missing
    and already-satisfied controls stay synchronous and add neither navigation nor a startup gate;
    the restored-push journey also proves its cold page is not replaced during reconnect.
- **Milestone 2.5 (after dogfooding):** split view with per-pane member lists, and the core keyboard shortcuts.
- **Milestone 4b:** replace gamja at irc.weblounge.org once the beta has proven itself.

## External dependencies

- **papo:** papo 0.1 pinned at `e89e100`, which masks credentials only in what failure replies,
  errors and Debug show, never in its own logic, so a password equal to a nick no longer stalls
  `set_nick` or `regain_nick`. The engine sends no server password, so papo's new `PASS`-after-`CAP LS`
  registration order doesn't reach it. The
  foreground and pageshow probe is `Client::check_connection`, which ends and redials a socket that
  stays silent past the 4s deadline. History needs chathistory, labeled-response and batch, and
  read markers need labeled-response, or papo refuses them up front; the engine treats either as
  unavailable then. DMs send to the nick and hold a
  papo `Watch` for peers we share no channel with. papo dropped `PeerKey`, so the DM identity guard
  is the engine's own `PeerPin`: the peer's account on TLS connections (persisted; papo's old pins
  still read) plus per-connection holder continuity that a rename away, quit or leaving every
  shared channel ends. Reactions, replies and deletions restore their target from the row's papo
  saved message reference; a row's bot flag is papo's `actor_is_bot()`. The end of papo's event stream
  counts as a lost connection. Bounded newest-page history after a cursor, server name rules,
  split-send reconciliation, multiline concatenation, correlated history responses and bounded
  request-state failures remain integrated as before.

import UserNotifications

/// Turns one relay push into notification content through push-payload, offering each better
/// version as soon as it has it; anything it can't prepare leaves the relay's placeholder.
struct PushPresenter {
  let storage: SharedStorage
  let center: UNUserNotificationCenter
  let offer: (UNNotificationContent) -> Void

  func present(_ placeholder: UNNotificationContent) async {
    guard let push = RelayPush(placeholder.userInfo), let prepared = push.prepare(storage) else {
      return
    }
    switch prepared.outcome {
    case .prepared(.visible(let visible)):
      await show(visible, over: placeholder)
      // Best effort: the notification is already shown, and the page still loads history.
      if let pushed = pushedRecord(in: prepared.json) {
        try? storage.appendPushedMessage(pushed)
      }
    case .failed(.decrypt):
      try? storage.flagForReregistration(routeId: push.routeId)
    case .prepared(.markread(let tag, let until)):
      await markRead(tag: tag, until: until, over: placeholder)
    case .prepared(.ping), .failed(.parse):
      return
    }
  }

  /// Offers the message before scanning what is delivered, so a stalled scan still shows it,
  /// sounding.
  private func show(_ visible: VisibleNotification, over placeholder: UNNotificationContent) async {
    let content = UNMutableNotificationContent()
    content.sound = placeholder.sound
    content.title = visible.title
    content.body = visible.body
    content.threadIdentifier = visible.threadId
    content.userInfo = visible.userInfo
    offer(content)
    let delivered = await center.deliveredNotifications().map(\.request)
    let stack = ChatterStack(visible, delivered: delivered)
    if !stack.sounds {
      content.sound = nil
      content.interruptionLevel = .passive
      offer(content)
    }
    let copies = earlierCopies(of: visible, in: delivered)
    center.removeDeliveredNotifications(withIdentifiers: copies + stack.replaced)
    if let tag = visible.conversationTag, copies.isEmpty {
      count(visible, tag: tag, into: content)
      offer(content)
    }
  }

  /// APNs picks the request identifier, so a re-delivery is matched by its msgid: the earlier
  /// copy is withdrawn, and whether there was one decides that the message isn't counted again.
  private func earlierCopies(of visible: VisibleNotification, in delivered: [UNNotificationRequest])
    -> [String]
  {
    guard let messageId = visible.messageId else { return [] }
    return delivered.filter { $0.content.userInfo["messageId"] as? String == messageId }
      .map(\.identifier)
  }

  /// iOS still shows the relay's placeholder, since hiding a push needs Apple's filtering
  /// entitlement; it is offered again only to carry the lowered badge.
  private func markRead(tag: String, until: String, over placeholder: UNNotificationContent) async {
    guard let untilMs = readMarkerMs(until) else { return }
    let applied = applyReadMarker(tag: tag, untilMs: untilMs)
    if let applied, let content = placeholder.mutableCopy() as? UNMutableNotificationContent {
      content.badge = NSNumber(value: applied.badge)
      offer(content)
    }
    await withdrawRead(tag: tag, untilMs: applied?.marker ?? untilMs)
  }

  /// Nil when the counts can't be read, which then stay untouched.
  private func applyReadMarker(tag: String, untilMs: UInt64) -> (marker: UInt64, badge: Int)? {
    guard let counts = try? storage.readNotificationCounts() else { return nil }
    var ledger = NotificationLedger(counts: counts)
    let marker = ledger.markRead(tag: tag, untilMs: untilMs)
    try? storage.writeNotificationCounts(ledger.counts)
    return (marker, ledger.badge)
  }

  private func withdrawRead(tag: String, untilMs: UInt64) async {
    let read = await center.deliveredNotifications()
      .filter { isRead($0.request.content.userInfo, tag: tag, untilMs: untilMs) }
      .map(\.request.identifier)
    center.removeDeliveredNotifications(withIdentifiers: read)
  }

  /// Counts that can't be read stay untouched, so a bad read never overwrites the page's.
  private func count(
    _ visible: VisibleNotification, tag: String, into content: UNMutableNotificationContent
  ) {
    guard let counts = try? storage.readNotificationCounts() else { return }
    var ledger = NotificationLedger(counts: counts)
    ledger.record(tag: tag, messageTime: visible.messageTime)
    try? storage.writeNotificationCounts(ledger.counts)
    content.badge = NSNumber(value: ledger.badge)
    content.body =
      PushPayload.countedBody(visible.body, count: ledger.count(tag: tag), newMessages: newMessages)
      ?? visible.body
  }
}

/// How a pushed line joins its conversation's delivered notifications (design 41): chatter
/// replaces the conversation's earlier chatter and sounds only after a quiet spell, while
/// mentions and direct messages always sound beside it. iOS can't drop a push, so a line whose
/// stack is unreadable sounds.
struct ChatterStack {
  /// The delivered chatter this line replaces.
  let replaced: [String]
  let sounds: Bool

  init(_ visible: VisibleNotification, delivered: [UNNotificationRequest]) {
    guard visible.isChatter, let tag = visible.conversationTag else {
      replaced = []
      sounds = true
      return
    }
    let chatter = delivered.filter {
      $0.content.userInfo["conversationTag"] as? String == tag
        && $0.content.userInfo["stream"] as? String == "chatter"
    }
    replaced = chatter.map(\.identifier)
    let shownMs = chatter.compactMap {
      ($0.content.userInfo["messageTime"] as? String).flatMap(serverTimeMs)
    }.max()
    sounds =
      visible.messageTime.flatMap(serverTimeMs).map {
        PushPayload.chatterSounds(lineMs: $0, shownMs: shownMs)
      } ?? true
  }
}

private let newMessages = NSLocalizedString(
  "notifications.new_messages", value: "· {count} new messages",
  comment: "The unread-count line under a notification; {count} is the number")

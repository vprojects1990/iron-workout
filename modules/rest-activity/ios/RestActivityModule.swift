import ActivityKit
import ExpoModulesCore

struct RestActivityStart: Record {
  @Field var startedAtMs: Double = 0
  @Field var endsAtMs: Double = 0
  @Field var next: String = ""
  @Field var lastTime: String? = nil
  @Field var overText: String = ""
}

/// The rest countdown Live Activity. Local only (no push token is ever requested).
/// At most one runs at a time: starting a new rest ends any earlier one.
public class RestActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RestActivity")

    /// False before iOS 16.2, or when Live Activities are turned off for the app in Settings.
    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    AsyncFunction("start") { (options: RestActivityStart) in
      guard #available(iOS 16.2, *) else { return }
      try await RestActivityController.start(options)
    }

    AsyncFunction("update") { (startedAtMs: Double, endsAtMs: Double) in
      guard #available(iOS 16.2, *) else { return }
      await RestActivityController.update(startedAtMs: startedAtMs, endsAtMs: endsAtMs)
    }

    /// Ends every rest activity at once, including one left over from before the app was closed.
    AsyncFunction("end") { () in
      guard #available(iOS 16.2, *) else { return }
      await RestActivityController.endAll()
    }
  }
}

@available(iOS 16.2, *)
enum RestActivityController {
  static func content(startedAtMs: Double, endsAtMs: Double) -> ActivityContent<RestAttributes.ContentState> {
    let endsAt = Date(timeIntervalSince1970: endsAtMs / 1000)
    // The progress and countdown ranges need start < end
    let startedAt = min(Date(timeIntervalSince1970: startedAtMs / 1000), endsAt.addingTimeInterval(-1))
    // Stale at the end time: iOS redraws the view as "Rest over" without waking the app
    return ActivityContent(state: .init(startedAt: startedAt, endsAt: endsAt), staleDate: endsAt)
  }

  static func start(_ options: RestActivityStart) async throws {
    await endAll()
    let attributes = RestAttributes(
      next: options.next,
      lastTime: options.lastTime,
      overText: options.overText
    )
    _ = try Activity.request(
      attributes: attributes,
      content: content(startedAtMs: options.startedAtMs, endsAtMs: options.endsAtMs),
      pushType: nil
    )
  }

  static func update(startedAtMs: Double, endsAtMs: Double) async {
    let next = content(startedAtMs: startedAtMs, endsAtMs: endsAtMs)
    for activity in Activity<RestAttributes>.activities {
      await activity.update(next)
    }
  }

  static func endAll() async {
    for activity in Activity<RestAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}

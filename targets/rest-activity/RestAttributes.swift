import ActivityKit
import Foundation

// Must match modules/rest-activity/ios/RestAttributes.swift exactly: ActivityKit pairs the app's
// activity with this widget by the type's name and its encoded fields.
@available(iOS 16.2, *)
struct RestAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    /// When this rest began (start of the progress bar).
    var startedAt: Date
    /// When this rest ends. Moves with −15 / +15 in the app.
    var endsAt: Date
  }

  /// "Next: Squat, set 3 of 4"
  var next: String
  /// "Last time 80 kg × 8", or nil when there's no earlier session.
  var lastTime: String?
  /// Shown once rest is over: "Time for set 3"
  var overText: String
}

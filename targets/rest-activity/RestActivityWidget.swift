import ActivityKit
import SwiftUI
import WidgetKit

// Effort Coral (DESIGN.md): the one accent, used for the countdown and progress only
private let coral = Color(red: 233 / 255, green: 69 / 255, blue: 96 / 255)

@main
struct RestActivityBundle: WidgetBundle {
  var body: some Widget {
    RestActivityWidget()
  }
}

struct RestActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RestAttributes.self) { context in
      RestLockScreenView(attributes: context.attributes, state: context.state, isOver: context.isStale)
    } dynamicIsland: { context in
      let isOver = context.isStale
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(isOver ? "REST OVER" : "REST")
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if isOver {
            Text(context.attributes.overText)
              .font(.headline)
              .lineLimit(1)
              .padding(.trailing, 4)
          } else {
            Countdown(state: context.state)
              .font(.title2.weight(.semibold))
              .foregroundStyle(coral)
              .padding(.trailing, 4)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 8) {
            if !isOver { RestProgress(state: context.state) }
            NextLine(attributes: context.attributes, isOver: isOver)
          }
          .padding(.horizontal, 4)
        }
      } compactLeading: {
        Image(systemName: "dumbbell.fill").foregroundStyle(coral)
      } compactTrailing: {
        if isOver {
          Image(systemName: "checkmark").foregroundStyle(coral)
        } else {
          Countdown(state: context.state)
            .font(.body.weight(.semibold))
            .foregroundStyle(coral)
            .frame(maxWidth: 44)
        }
      } minimal: {
        if isOver {
          Image(systemName: "checkmark").foregroundStyle(coral)
        } else {
          ProgressView(timerInterval: context.state.startedAt...context.state.endsAt, countsDown: false) {
            EmptyView()
          } currentValueLabel: {
            EmptyView()
          }
          .progressViewStyle(.circular)
          .tint(coral)
        }
      }
    }
  }
}

/// Lock Screen and banner: label and countdown, a progress bar that fills as rest passes, then the next set.
struct RestLockScreenView: View {
  let attributes: RestAttributes
  let state: RestAttributes.ContentState
  let isOver: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) {
        Text(isOver ? "REST OVER" : "REST")
          .font(.caption.weight(.semibold))
          .tracking(0.5)
          .foregroundStyle(.secondary)
        Spacer()
        if isOver {
          Text(attributes.overText)
            .font(.headline)
        } else {
          Countdown(state: state)
            .font(.system(size: 34, weight: .semibold))
            .foregroundStyle(coral)
        }
      }
      if !isOver { RestProgress(state: state) }
      NextLine(attributes: attributes, isOver: isOver)
    }
    .padding(16)
  }
}

/// Counts down by itself: iOS redraws it every second without waking the app.
struct Countdown: View {
  let state: RestAttributes.ContentState

  var body: some View {
    Text(timerInterval: state.startedAt...state.endsAt, countsDown: true)
      .monospacedDigit()
      .multilineTextAlignment(.trailing)
  }
}

struct RestProgress: View {
  let state: RestAttributes.ContentState

  var body: some View {
    // iOS's own track is almost invisible on the dark Lock Screen panel, so draw one behind it
    ZStack {
      Capsule()
        .fill(Color.primary.opacity(0.18))
        .frame(height: 4)
      ProgressView(timerInterval: state.startedAt...state.endsAt, countsDown: false) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
      .tint(coral)
    }
  }
}

struct NextLine: View {
  let attributes: RestAttributes
  let isOver: Bool

  var body: some View {
    // Once rest is over "Time for …" is the headline (Lock Screen and expanded island), so only last time's values stay
    let parts = isOver ? [attributes.lastTime].compactMap { $0 } : [attributes.next, attributes.lastTime].compactMap { $0 }
    if !parts.isEmpty {
      Text(parts.joined(separator: " · "))
        .font(.subheadline)
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
  }
}

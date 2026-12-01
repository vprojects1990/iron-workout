/**
 * The rest countdown on the Lock Screen and in the Dynamic Island (a Live Activity).
 * Local only: started, updated and ended by the app through modules/rest-activity. No push, no App Group.
 *
 * @type {import('@bacons/apple-targets/app.plugin').Config}
 */
module.exports = {
  type: 'widget',
  name: 'RestLiveActivity',
  bundleIdentifier: '.RestLiveActivity',
  // ActivityKit with ActivityContent and staleDate
  deploymentTarget: '16.2',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
  colors: {
    // Effort Coral (DESIGN.md), the countdown and progress colour
    $accent: '#E94560',
  },
};

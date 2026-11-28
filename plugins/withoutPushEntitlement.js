/**
 * Remove the push-notification entitlement (`aps-environment`) that expo-notifications adds.
 *
 * Iron Workout only schedules *local* notifications (the rest-over alert), which need no
 * entitlement. A free Apple ID (Personal Team) can't sign apps that request push, so leaving
 * it in would break `npm run ios:phone`.
 *
 * Listed in app.config.ts *before* 'expo-notifications': mods run in reverse order of
 * registration, so this one runs after expo-notifications has added the key.
 */
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, cfg => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });
};

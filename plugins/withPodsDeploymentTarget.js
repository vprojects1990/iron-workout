/**
 * Raises every CocoaPods target to the app's minimum iOS version.
 *
 * Xcode 27 refuses to build pod targets whose IPHONEOS_DEPLOYMENT_TARGET is
 * below iOS 15 (e.g. RNSVG's and SDWebImage's resource bundles declare 12.4 / 9.0).
 * Expo regenerates the Podfile on prebuild, so this lives in a config plugin.
 */
const { withDangerousMod, CodeGenerator } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MIN_IOS = '15.1'; // Expo SDK 54 minimum

module.exports = function withPodsDeploymentTarget(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      const contents = fs.readFileSync(podfile, 'utf8');
      const result = CodeGenerator.mergeContents({
        tag: 'iron-workout-pods-deployment-target',
        src: contents,
        newSrc: [
          '    installer.pods_project.targets.each do |target|',
          '      target.build_configurations.each do |bc|',
          `        if bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < ${MIN_IOS}`,
          `          bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_IOS}'`,
          '        end',
          '      end',
          '    end',
        ].join('\n'),
        anchor: /post_install do \|installer\|/,
        offset: 1,
        comment: '#',
      });
      if (result.didMerge) fs.writeFileSync(podfile, result.contents);
      return cfg;
    },
  ]);
};

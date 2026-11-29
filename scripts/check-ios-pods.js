#!/usr/bin/env node
/**
 * Fails if a package with iOS native code isn't installed in the Xcode project.
 *
 * `expo prebuild` only runs `pod install` when it thinks dependencies changed, so a new native
 * package can be left out of the build. The app then compiles fine and crashes at launch with
 * "Cannot find native module …" (this happened with expo-notifications in v1.10.0).
 * Run after `pod install`; used by scripts/install-iphone.sh.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const lockPath = path.join(root, 'ios', 'Podfile.lock');

function autolinking(args) {
  let out;
  try {
    out = execFileSync('npx', ['expo-modules-autolinking', ...args, '--platform', 'ios', '--json'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'], // show autolinking's own errors
    });
    return JSON.parse(out);
  } catch (e) {
    console.error(`✗ Couldn't list the native modules (expo-modules-autolinking ${args[0]}): ${e.message}`);
    process.exit(1);
  }
}

/** Pod names the app should contain: Expo modules plus React Native libraries. */
function expectedPods() {
  const pods = new Map(); // pod name -> package
  for (const m of autolinking(['resolve']).modules ?? []) {
    for (const p of m.pods ?? []) pods.set(p.podName, m.packageName);
  }
  const deps = autolinking(['react-native-config']).dependencies ?? {};
  for (const [name, dep] of Object.entries(deps)) {
    const spec = dep?.platforms?.ios?.podspecPath;
    // Assumes the podspec file is named after the pod (true for every library here). If one
    // ever isn't, this check fails the build rather than letting a broken one through.
    if (spec) pods.set(path.basename(spec, '.podspec'), name);
  }
  return pods;
}

function installedPods() {
  if (!fs.existsSync(lockPath)) return null;
  const lock = fs.readFileSync(lockPath, 'utf8');
  const section = lock.split(/\n(?=[A-Z][A-Z ]+:)/)[0]; // the PODS: list
  const names = new Set();
  for (const m of section.matchAll(/^ {2}- "?([A-Za-z0-9_\-+.]+)/gm)) names.add(m[1].split('/')[0]);
  return names;
}

const installed = installedPods();
if (!installed) {
  console.error('✗ ios/Podfile.lock is missing: run `cd ios && pod install`.');
  process.exit(1);
}
const expected = expectedPods();
const missing = [...expected].filter(([pod]) => !installed.has(pod));
if (missing.length > 0) {
  console.error('✗ These native modules are not installed in the iOS project, so the app would crash at launch:');
  for (const [pod, pkg] of missing) console.error(`    ${pkg} (pod ${pod})`);
  console.error('  Run `cd ios && pod install`, then build again.');
  process.exit(1);
}
console.log(`✔ All ${expected.size} native modules are installed.`);

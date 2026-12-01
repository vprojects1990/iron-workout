#!/usr/bin/env node
/** Writes constants/changelog.generated.json from CHANGELOG.md (npm run changelog). */
const fs = require('fs');
const path = require('path');
const { parseChangelog } = require('./changelog-parse');

const root = path.join(__dirname, '..');
const versions = parseChangelog(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'));
const out = path.join(root, 'constants', 'changelog.generated.json');
fs.writeFileSync(out, `${JSON.stringify(versions, null, 2)}\n`);
console.log(`✔ Change Log: ${versions.length} versions → ${path.relative(root, out)}`);

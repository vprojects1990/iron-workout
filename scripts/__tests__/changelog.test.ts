import fs from 'fs';
import path from 'path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseChangelog } = require('../changelog-parse');

const FIXTURE = `# Changelog

Intro text.

## [Unreleased]

### Changed
- Not shipped yet

## [1.2.0] - 2026-12-01

### Fixed
- A **bold** fix in \`code\`, see [the docs](https://example.com)

### Added
- A feature that wraps
  onto a second line
- Parent item:
  - nested one — with a dash
    - deeper

### Security
- Hidden

## [1.1.0] - 2026-11-30

### Notes
- Only notes, so this version is dropped

## [1.0.0] - 2026-11-29

### Removed
- Old thing
`;

describe('parseChangelog', () => {
  const versions = parseChangelog(FIXTURE);

  it('skips Unreleased and versions with nothing to show, newest first', () => {
    expect(versions.map((v: { version: string }) => v.version)).toEqual(['1.2.0', '1.0.0']);
    expect(versions[0].date).toBe('2026-12-01');
  });

  it('keeps Added, Changed, Fixed and Removed in that order, and drops the rest', () => {
    expect(versions[0].groups.map((g: { title: string }) => g.title)).toEqual(['Added', 'Fixed']);
  });

  it('joins wrapped lines and keeps nested bullets under their parent', () => {
    const added = versions[0].groups[0].items;
    expect(added[0]).toEqual({ text: 'A feature that wraps onto a second line', sub: [] });
    expect(added[1]).toEqual({ text: 'Parent item:', sub: ['nested one, with a dash', 'deeper'] });
  });

  it('removes markdown', () => {
    expect(versions[0].groups[1].items[0].text).toBe('A bold fix in code, see the docs');
  });
});

describe('constants/changelog.generated.json', () => {
  it('matches CHANGELOG.md (run `npm run changelog` if this fails)', () => {
    const root = path.join(__dirname, '..', '..');
    const expected = parseChangelog(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'));
    const actual = JSON.parse(fs.readFileSync(path.join(root, 'constants', 'changelog.generated.json'), 'utf8'));
    expect(actual).toEqual(expected);
  });
});

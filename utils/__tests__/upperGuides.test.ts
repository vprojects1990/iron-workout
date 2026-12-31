import { upperGuide } from '../upperGuides';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

const folder = join(__dirname, '../../modules/iron-guides/ios/IronGuidesData/data');
const ids = [
  'chest-press-machine',
  'lat-pulldown',
  't-bar-row',
  'tricep-pushdown',
  'wide-grip-cable-row',
  'preacher-curl-dumbbell',
  'overhead-press-barbell',
  'chest-fly-dumbbell',
  'preacher-curl',
];
test('only the ten unique Upper A/B examples are packaged', () => {
  const clips = ids.map((id) => upperGuide(id, '')?.[0]);
  clips.push(upperGuide('custom-local', 'Back Row - Lat Focus')?.[0]);
  expect(upperGuide('squat-barbell', 'Squat')).toBeUndefined();
  expect(upperGuide('custom-local', 'Some other row')).toBeUndefined();
  expect(new Set(clips).size).toBe(10);
  expect(readdirSync(join(folder, 'clips')).sort()).toEqual(clips.map((id) => id + '-male.bin').sort());
  const catalog = JSON.parse(readFileSync(join(folder, 'catalog.json'), 'utf8'));
  expect(catalog.map((x: { id: string }) => x.id).sort()).toEqual(clips.sort());
});
test('all shared offline resources required by the included clips exist', () => {
  for (const file of readdirSync(join(folder, 'clips'))) {
    const bytes = readFileSync(join(folder, 'clips', file));
    const header = JSON.parse(bytes.subarray(8, bytes.readUInt32LE(4)).toString());
    const names = [
      header.prop,
      header.stationary,
      ...(header.rigid ?? []),
      ...(header.pieces ?? []).map((p: string[]) => p[0]),
    ].filter(Boolean);
    for (const ext of ['.json', '.bin']) {
      expect(existsSync(join(folder, 'rigs', header.rig + ext))).toBe(true);
      for (const name of names) expect(existsSync(join(folder, 'equipment', name + ext))).toBe(true);
    }
  }
  expect(existsSync(join(folder, 'skins/male.jpg'))).toBe(true);
});

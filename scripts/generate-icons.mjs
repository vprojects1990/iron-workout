// Builds the app icon set from one barbell drawing.
// Usage: npm run icons (writes assets/images/logo.svg and every icon PNG).
// To change the icon, edit the geometry below and run it again.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'images');

const NAVY = '#1A1A2E'; // Ink Navy (DESIGN.md)
const CORAL = '#E94560'; // Effort Coral (DESIGN.md)

// A side-on loaded barbell on a 1024 canvas, symmetric about x = 512 and centred on y = 512.
// Left-side parts as [x, width, height, cornerRadius]; the right side is mirrored.
const PARTS = [
  [128, 42, 52, 8], // end cap
  [182, 60, 210, 24], // small plate
  [254, 76, 300, 28], // large plate
];
const BAR = { x: 300, width: 424, height: 50 }; // runs under both large plates

function mark(fill) {
  const rect = (x, w, h, r) => `<rect x="${x}" y="${512 - h / 2}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const shapes = [rect(BAR.x, BAR.width, BAR.height, 0)];
  for (const [x, w, h, r] of PARTS) {
    shapes.push(rect(x, w, h, r), rect(1024 - x - w, w, h, r));
  }
  return shapes.join('\n  ');
}

// scale shrinks the mark about the centre (Android's adaptive icon crops to a circle, so it needs room)
function svg({ fill, background, scale = 1 }) {
  const bg = background ? `<rect width="1024" height="1024" fill="${background}"/>\n  ` : '';
  const t = (1 - scale) * 512;
  return `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  ${bg}<g transform="translate(${t} ${t}) scale(${scale})">
  ${mark(fill)}
  </g>
</svg>
`;
}

const logo = svg({ fill: CORAL, background: NAVY });
writeFileSync(path.join(OUT, 'logo.svg'), logo);

const outputs = [
  // iOS rejects transparency in the main icon, so flatten onto navy
  { file: 'icon.png', size: 1024, svg: logo, opaque: true },
  // iOS 18 dark: the system draws its own dark background behind a transparent icon
  { file: 'icon-dark.png', size: 1024, svg: svg({ fill: CORAL }) },
  // iOS 18 tinted: a white mark on black; iOS recolours it by brightness.
  // It must be opaque: Expo flattens a transparent tinted icon onto white, which hides a white mark
  { file: 'icon-tinted.png', size: 1024, svg: svg({ fill: '#FFFFFF', background: '#000000' }), opaque: true },
  // Android adaptive foreground: keep the mark inside the 66% safe zone
  { file: 'adaptive-icon.png', size: 1024, svg: svg({ fill: CORAL, scale: 0.72 }) },
  // The native splash and animated handoff both draw this at full screen width.
  { file: 'splash-icon.png', size: 2048, svg: svg({ fill: CORAL }) },
  { file: 'favicon.png', size: 48, svg: logo, opaque: true },
];

for (const o of outputs) {
  let img = sharp(Buffer.from(o.svg), { density: 72 * (o.size / 1024) * 4 }).resize(o.size, o.size);
  if (o.opaque) img = img.flatten({ background: NAVY }).removeAlpha(); // the SVG's own background shows; navy only fills gaps
  await img.png().toFile(path.join(OUT, o.file));
  console.log(`wrote ${o.file} (${o.size}px)`);
}

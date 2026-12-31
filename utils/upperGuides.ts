const guides: Record<string, [string, string]> = {
  'chest-press-machine': ['machine-chest-press', 'Machine chest press'],
  'lat-pulldown': ['lat-pulldown', 'Lat pulldown'],
  't-bar-row': ['chest-supported-t-bar-row', 'Chest-supported T-bar row'],
  'tricep-pushdown': ['cable-bar-pushdown', 'Straight-bar pushdown'],
  'wide-grip-cable-row': ['wide-grip-seated-cable-row', 'Wide-grip seated cable row'],
  'preacher-curl-dumbbell': ['dumbbell-preacher-curl', 'Dumbbell preacher curl'],
  'overhead-press-barbell': ['selectorized-overhead-press-machine', 'Pin-loaded shoulder press'],
  'chest-fly-dumbbell': ['dumbbell-chest-fly', 'Flat dumbbell fly'],
  'preacher-curl': ['ez-bar-preacher-curl', 'EZ-bar preacher curl'],
};
export function upperGuide(id: string, name: string): [string, string] | undefined {
  if (id.startsWith('custom-') && name.trim().toLowerCase() === 'back row - lat focus')
    return ['hammer-strength-iso-lateral-row', 'Iso-lateral machine row'];
  return Object.prototype.hasOwnProperty.call(guides, id) ? guides[id] : undefined;
}

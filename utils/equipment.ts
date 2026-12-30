export type Unit = 'kg' | 'lbs';
export type Rule = { step: number } | { stack: number[] };
export const categories = ['barbell', 'dumbbell', 'machine', 'cable'] as const;
export type Category = (typeof categories)[number];
export type Plate = { weight: number; pairs: number };
export type Gym = {
  name: string;
  unit: Unit;
  available?: string[];
  steps: Record<Category, number>;
  rules: Record<string, Rule>;
  bars: Record<string, number>;
  plates: Plate[];
};
export type Equipment = { active: string | null; gyms: Gym[] };
export function newGym(unit: Unit, name: string): Gym {
  const kg = unit === 'kg';
  return {
    name,
    unit,
    steps: { barbell: kg ? 2.5 : 5, dumbbell: kg ? 2 : 5, machine: kg ? 2.5 : 5, cable: kg ? 2.5 : 5 },
    rules: {},
    bars: kg
      ? { Olympic: 20, EZ: 10, Trap: 25, Smith: 15, Custom: 10 }
      : { Olympic: 45, EZ: 20, Trap: 55, Smith: 35, Custom: 25 },
    plates: (kg ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5]).map((weight) => ({
      weight,
      pairs: weight === (kg ? 20 : 45) ? 4 : 1,
    })),
  };
}
export function validWeight(n: unknown): n is number {
  return typeof n === 'number' && n > 0 && n <= 1000 && Math.abs(Math.round(n * 100) - n * 100) < 1e-7;
}
export function validGym(g: Gym) {
  return (
    !!g &&
    typeof g.name === 'string' &&
    !!g.name.trim() &&
    ['kg', 'lbs'].includes(g.unit) &&
    (g.available === undefined || (Array.isArray(g.available) &&
      g.available.every(k => typeof k === 'string'))) &&
    categories.every((k) => validWeight(g.steps?.[k])) &&
    Object.keys(newGym(g.unit, '').bars).every((k) => validWeight(g.bars?.[k]) || g.bars?.[k] === 0) &&
    Array.isArray(g.plates) &&
    g.plates.length > 0 &&
    g.plates.length <= 16 &&
    g.plates.every((p) => validWeight(p.weight) && Number.isInteger(p.pairs) && p.pairs >= 1 && p.pairs <= 20) &&
    new Set(g.plates.map((p) => p.weight)).size === g.plates.length &&
    !!g.rules &&
    Object.values(g.rules).every((r) =>
      'step' in r
        ? validWeight(r.step)
        : Array.isArray(r.stack) &&
          r.stack.length > 0 &&
          r.stack.every((v, i) => validWeight(v) && (!i || v > r.stack[i - 1]!)),
    )
  );
}
export function decodeEquipment(value: Equipment): Equipment | undefined {
  try {
    if (!Array.isArray(value?.gyms) || !value.gyms.every(validGym)) return;
    return { gyms: value.gyms, active: value.gyms.some((g) => g.name === value.active) ? value.active : null };
  } catch {
    return;
  }
}
export function activeGym(data?: Equipment) {
  return data?.gyms.find((g) => g.name === data.active);
}
export function convertLoad(value: number, from: Unit, to: Unit) {
  return from === to ? value : Math.round((from === 'kg' ? value * 2.20462 : value / 2.20462) * 100) / 100;
}
export function nextLoad(g: Gym, id: string, category: string, kg: number, unit: Unit) {
  const current = convertLoad(kg, 'kg', g.unit);
  const rule = g.rules[id];
  const step = rule && 'step' in rule ? rule.step : g.steps[category as Category];
  // Keep bar inventory and machine stacks in their original units, even after switching display units.
  const target =
    rule && 'stack' in rule
      ? rule.stack.find((n) => n > current + 0.005)
      : step
        ? Math.round((current + step) * 100) / 100
        : undefined;
  if (!target) return null;
  const display = convertLoad(target, g.unit, unit);
  if (display > 1000) return null;
  return {
    display,
    kg: unit === 'kg' ? display : Math.round((display / 2.20462) * 1000) / 1000,
    increase: Math.round((display - convertLoad(kg, 'kg', unit)) * 100) / 100,
  };
}

// Bounded subset sum in hundredths. Each plate represents one matched pair.
// A linked path keeps earlier solutions immutable when a shorter combination is found.
type Path = { count: number; weight: number; prev: Path | null };
export function calculatePlates(bar: number, plates: Plate[], target: number) {
  const base = Math.round(bar * 100);
  const goal = Math.round(target * 100);
  const loads = new Map<number, Path | null>([[base, null]]);
  let upper = Infinity;
  for (const { weight, pairs } of [...plates].sort((a, b) => b.weight - a.weight)) {
    const step = Math.round(weight * 100) * 2;
    for (let i = 0; i < pairs; i++) {
      for (const [sum, path] of [...loads]) {
        const total = sum + step;
        if (total > upper || total > 100000) continue;
        if (total > goal) upper = total;
        const count = (path?.count ?? 0) + 1;
        if ((loads.get(total)?.count ?? Infinity) > count) loads.set(total, { count, weight, prev: path });
      }
    }
  }
  let low = -Infinity,
    high = Infinity;
  for (const n of loads.keys()) {
    if (n <= goal) low = Math.max(low, n);
    if (n >= goal) high = Math.min(high, n);
  }
  return [...new Set([low, high])].filter(Number.isFinite).map((total) => {
    const side = new Map<number, number>();
    for (let p = loads.get(total); p; p = p.prev) side.set(p.weight, (side.get(p.weight) ?? 0) + 1);
    return { total: total / 100, side: [...side].sort(([a], [b]) => b - a) };
  });
}

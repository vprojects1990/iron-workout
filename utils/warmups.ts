import { calculatePlates, convertLoad, type Gym, type Unit, type Category } from './equipment';
import type { ActiveSetData } from '@/types';

export type WarmTarget = { weight: number; reps: number };

export function warmLoads(
  gym: Gym,
  id: string,
  equipment: string,
  unit: Unit,
  working: number,
  bar: string,
  exact = false,
  baseKg = 0,
) {
  const rule = gym.rules[id];
  const limit = convertLoad(working, unit, gym.unit);
  const configured = gym.steps[equipment as Category];
  const standard = gym.unit === 'lbs' ? 5 : equipment === 'dumbbell' ? 2 : 2.5;
  const step =
    rule && 'step' in rule
      ? rule.step
      : configured && (configured !== standard || gym.customSteps?.includes(equipment as Category))
        ? configured
        : 5;
  let floor = 0;
  return [0.5, 0.8].map((fraction) => {
    if (exact) return Math.round(working * fraction * 100) / 100;
    const goal = limit * fraction;
    let choices: number[];
    if (equipment !== 'plateLoaded' && rule && 'stack' in rule) choices = rule.stack;
    else if (equipment === 'barbell' || equipment === 'plateLoaded') {
      const rounded = Math.round(goal / step) * step;
      const base =
        equipment === 'plateLoaded' ? convertLoad(baseKg, 'kg', gym.unit) : (gym.bars[bar] ?? gym.bars.Olympic!);
      choices = calculatePlates(base, gym.plates, Math.max(rounded, floor + 0.01)).map((p) => p.total);
      if (!choices.some((w) => w > floor && w < limit))
        choices = calculatePlates(base, gym.plates, Math.min(limit - 0.01, Math.max(goal, floor + 0.01))).map(
          (p) => p.total,
        );
    } else {
      const n = Math.max(Math.floor(goal / step), Math.floor(floor / step + 1e-7) + 1);
      choices = [n, n + 1].map((i) => Math.round(i * step * 100) / 100);
    }
    const best = choices
      .filter((w) => w > floor && w < limit)
      .sort((a, b) => Math.abs(a - goal) - Math.abs(b - goal) || b - a)[0];
    if (!best) return null;
    floor = best;
    return convertLoad(best, gym.unit, unit);
  });
}

export function withWarmups(sets: ActiveSetData[], targets: WarmTarget[], stamp: string): ActiveSetData[] {
  const working = sets.filter((s) => !s.isWarmup);
  if (sets.some((s) => s.completed) || !working.length || working.length + targets.length > 100) return sets;
  const warmups = targets.map((target, i) => ({
    ...target,
    id: 'pending-warm-' + stamp + '-' + i,
    setNumber: i + 1,
    isWarmup: true,
    completed: false,
    dbSynced: false,
    rir: null,
  }));
  return [...warmups, ...working.map((s, i) => ({ ...s, setNumber: targets.length + i + 1 }))];
}

import { calculatePlates, convertLoad, type Gym, type Unit, type Category } from './equipment';
import type { ActiveSetData } from '@/types';

export type WarmTarget = { weight: number; reps: number };

export function warmLoads(gym: Gym, id: string, equipment: string, unit: Unit, working: number, bar: string) {
  const rule = gym.rules[id];
  const limit = convertLoad(working, unit, gym.unit);
  const step = rule && 'step' in rule ? rule.step : gym.steps[equipment as Category];
  let floor = 0;
  return [0.5, 0.8].map((fraction) => {
    const goal = limit * fraction;
    let choices: number[];
    if (rule && 'stack' in rule) choices = rule.stack;
    else if (equipment === 'barbell') {
      const base = gym.bars[bar] ?? gym.bars.Olympic!;
      choices = calculatePlates(base, gym.plates, Math.max(goal, floor + 0.01)).map((p) => p.total);
    } else if (step) {
      const n = Math.max(Math.floor(goal / step), Math.round(floor / step) + 1);
      choices = [n, n + 1].map((i) => Math.round(i * step * 100) / 100);
    } else choices = [Math.round(goal * 100) / 100];
    const best = choices
      .filter((w) => w > floor && w < limit)
      .sort((a, b) => Math.abs(a - goal) - Math.abs(b - goal) || a - b)[0];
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

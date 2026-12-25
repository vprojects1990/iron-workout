import { planOverview } from '../planOverview';
import { toSaveRows } from '../templateTargets';

it('counts setup and rests between sets only, with unique muscle groups', () => {
  const plan = planOverview([
    { muscle: 'chest', sets: 4, rest: 180 },
    { muscle: 'chest', sets: 1, rest: 180 },
    { muscle: 'back', sets: 3, rest: 60 },
  ]);
  expect(plan).toEqual({ minutes: 20, muscles: ['chest', 'back'] });
  expect(planOverview([])).toEqual({ minutes: 0, muscles: [] });
});

it('keeps rest and rep targets on the moved exercise and allows clearing a rest override', () => {
  const plan = { exerciseId: 'a', targetSets: 4, targetRepMin: 6, targetRepMax: 8, restSeconds: 120 };
  const other = { ...plan, exerciseId: 'b', restSeconds: null };
  expect(toSaveRows([other, plan])[1]).toEqual(plan);
  expect(toSaveRows([other])[0].restSeconds).toBeUndefined();
});

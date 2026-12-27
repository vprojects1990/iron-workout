import { buildExerciseHistory, strengthSeries } from "../exerciseHistory";
import { strengthDashboard, strengthTrend } from '../strength';

test('one off day does not turn consistent lifts into a decline', () => {
  expect(strengthTrend([100, 100, 100, 100, 100])).toBeNull();
  expect(strengthTrend([100, 100, 100, 100, 100, 60])?.label).toBe('Plateau');
  expect(strengthTrend([100, 100, 100, 102, 102, 60])?.label).toBe('Improving');
  expect(strengthTrend([100, 100, 100, 98, 98, 110])?.label).toBe('Declining');
});

test('records use earlier workouts only and keep separate best set and estimated records', () => {
  const sessions = ['a', 'b', 'c', 'd'].map((id, i) => ({
    id,
    templateId: null,
    templateName: 'Upper',
    startedAt: new Date(i),
    completedAt: new Date(i),
    durationSeconds: 60,
  }));
  const sets = sessions.map(({ id }, i) => ({
    sessionId: id,
    exerciseId: 'lift',
    setNumber: 1,
    weight: i === 0 ? 90 : 100,
    reps: [15, 4, 8, 8][i]!,
    restSeconds: null,
  }));
  const { lifts, timeline } = strengthDashboard({
    sessions,
    sets: [...sets.reverse(), { ...sets[0]!, setNumber: 2, weight: 0 }],
    exercises: new Map([['lift', { id: 'lift', name: 'Bench', primaryMuscle: 'Chest' }]]),
  });
  expect(lifts[0]).toMatchObject({
    volume: 1350,
    volumeDate: new Date(0),
    maxWeight: 100,
    weightDate: new Date(1),
    estimateDate: new Date(2),
  });
  expect(timeline.map((t) => [t.sessionId, t.label])).toEqual([
    ['c', 'Est. 1RM'],
    ['b', 'Heaviest'],
  ]);
});

test('the selected period keeps all-time records and actual declines', () => {
  const history = buildExerciseHistory([100,90,105,95].map((weight,i) => ({
    sessionId:String(i),completedAt:new Date(2026,i===0?0:5,1+i),templateName:'Upper',setNumber:1,weight,reps:5
  })));
  const {inWindow} = strengthSeries(history,'heaviest',1,new Date(2026,5,20));
  expect(inWindow.map(p=>[p.value,p.highlight])).toEqual([[90,false],[105,true],[95,false]]);
  expect(strengthSeries(history,'volume',0,new Date()).inWindow[0]?.value).toBe(500);
});

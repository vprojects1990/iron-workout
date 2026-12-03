import {
  dayDisplayName,
  firstFreeWeekday,
  isEmptyPlan,
  planSplitEdit,
  toEditableDays,
  validateSplitEdit,
  type OriginalDay,
} from '../splitEdit';

const original: { name: string; description: string | null; days: OriginalDay[] } = {
  name: 'Upper Lower',
  description: null,
  days: [
    { id: 'mon', name: 'Monday - Upper', dayOfWeek: 0, exerciseCount: 6, orderIndex: 0 },
    { id: 'tue', name: 'Tuesday - Lower', dayOfWeek: 1, exerciseCount: 5, orderIndex: 1 },
    { id: 'thu', name: 'Thursday - Upper B', dayOfWeek: 3, exerciseCount: 6, orderIndex: 2 },
    { id: 'fri', name: 'Friday - Lower B', dayOfWeek: 4, exerciseCount: 2, orderIndex: 3 },
  ],
};
const edited = (patch: Partial<{ name: string; description: string }> = {}, days = toEditableDays(original.days)) => ({
  name: 'Upper Lower',
  description: '',
  days,
  ...patch,
});

describe('day names', () => {
  it('follow the split wizard: weekday then name, or just the name', () => {
    expect(dayDisplayName(' Upper ', 0)).toBe('Monday - Upper');
    expect(dayDisplayName('Upper', null)).toBe('Upper');
  });

  it('are edited without the weekday prefix', () => {
    expect(toEditableDays(original.days).map(d => d.suffix)).toEqual(['Upper', 'Lower', 'Upper B', 'Lower B']);
  });
});

describe('planSplitEdit', () => {
  it('writes nothing when nothing changed', () => {
    expect(isEmptyPlan(planSplitEdit(original, edited()))).toBe(true);
  });

  it('renames the split and sets a description', () => {
    const plan = planSplitEdit(original, edited({ name: ' PPL ', description: '4 days a week' }));
    expect(plan.split).toEqual({ name: 'PPL', description: '4 days a week' });
    expect(plan.updates).toEqual([]);
  });

  it('moves a day to another weekday, renaming it and keeping weekday order', () => {
    const days = toEditableDays(original.days).map(d => (d.id === 'fri' ? { ...d, dayOfWeek: 5 } : d));
    const plan = planSplitEdit(original, edited({}, days));
    expect(plan.updates).toEqual([{ id: 'fri', name: 'Saturday - Lower B', dayOfWeek: 5, orderIndex: 3 }]);
  });

  it('reorders when a day moves before another', () => {
    const days = toEditableDays(original.days).map(d => (d.id === 'fri' ? { ...d, dayOfWeek: 2 } : d));
    const plan = planSplitEdit(original, edited({}, days));
    expect(plan.updates).toEqual([
      { id: 'fri', name: 'Wednesday - Lower B', dayOfWeek: 2, orderIndex: 2 },
      { id: 'thu', name: 'Thursday - Upper B', dayOfWeek: 3, orderIndex: 3 },
    ]);
  });

  it('adds and removes days', () => {
    const days = [
      ...toEditableDays(original.days).filter(d => d.id !== 'tue'),
      { key: 'new', id: null, suffix: 'Arms', dayOfWeek: 5, exerciseCount: 0 },
    ];
    const plan = planSplitEdit(original, edited({}, days));
    expect(plan.deletes).toEqual(['tue']);
    expect(plan.inserts).toEqual([{ name: 'Saturday - Arms', dayOfWeek: 5, orderIndex: 3 }]);
    // Days after the removed one move up
    expect(plan.updates.map(u => [u.id, u.orderIndex])).toEqual([['thu', 1], ['fri', 2]]);
  });

  it('opens clean for days stored out of weekday order, or with older names', () => {
    const messy = {
      name: 'Upper Lower ',
      description: ' ',
      days: [
        { id: 'wed', name: 'Wednesday - Legs', dayOfWeek: 2, exerciseCount: 5, orderIndex: 0 },
        { id: 'mon', name: 'Upper', dayOfWeek: 0, exerciseCount: 6, orderIndex: 1 }, // weekday, no prefix
        { id: 'fri', name: 'Monday - Pull', dayOfWeek: 4, exerciseCount: 4, orderIndex: 2 }, // prefix doesn't match
        { id: 'any', name: 'Tuesday - Arms', dayOfWeek: null, exerciseCount: 3, orderIndex: 3 }, // prefix, no weekday
      ],
    };
    const plan = planSplitEdit(messy, { name: 'Upper Lower ', description: ' ', days: toEditableDays(messy.days) });
    expect(isEmptyPlan(plan)).toBe(true);
  });

  it('only rewrites the day that was edited, leaving older names alone', () => {
    const messy = {
      name: 'Split',
      description: null,
      days: [
        { id: 'mon', name: 'Upper', dayOfWeek: 0, exerciseCount: 6, orderIndex: 1 },
        { id: 'wed', name: 'Wednesday - Legs', dayOfWeek: 2, exerciseCount: 5, orderIndex: 0 },
      ],
    };
    const days = toEditableDays(messy.days).map(d => (d.id === 'wed' ? { ...d, suffix: 'Lower' } : d));
    const plan = planSplitEdit(messy, { name: 'Split', description: '', days });
    expect(plan.updates).toEqual([{ id: 'wed', name: 'Wednesday - Lower', dayOfWeek: 2, orderIndex: 0 }]);
  });

  it('puts days into weekday order once a day moves', () => {
    const messy = {
      name: 'Split',
      description: null,
      days: [
        { id: 'wed', name: 'Wednesday - Legs', dayOfWeek: 2, exerciseCount: 5, orderIndex: 0 },
        { id: 'mon', name: 'Monday - Upper', dayOfWeek: 0, exerciseCount: 6, orderIndex: 1 },
      ],
    };
    const days = toEditableDays(messy.days).map(d => (d.id === 'wed' ? { ...d, dayOfWeek: 3 } : d));
    const plan = planSplitEdit(messy, { name: 'Split', description: '', days });
    expect(plan.updates).toEqual([
      { id: 'mon', name: 'Monday - Upper', dayOfWeek: 0, orderIndex: 0 },
      { id: 'wed', name: 'Thursday - Legs', dayOfWeek: 3, orderIndex: 1 },
    ]);
  });

  it('never touches the split row for standalone workouts', () => {
    const plan = planSplitEdit({ ...original, name: null }, { name: null, description: '', days: toEditableDays(original.days) });
    expect(plan.split).toBeNull();
  });
});

describe('validateSplitEdit', () => {
  const days = toEditableDays(original.days);

  it('accepts a valid split', () => {
    expect(validateSplitEdit('Upper Lower', days)).toEqual([]);
  });

  it('rejects two days on the same weekday', () => {
    const clash = days.map(d => (d.id === 'fri' ? { ...d, dayOfWeek: 3 } : d));
    expect(validateSplitEdit('Upper Lower', clash)).toEqual([
      'Two days are on Thursday. Each weekday can have one workout.',
    ]);
  });

  it('allows several days with no weekday', () => {
    const any = days.map(d => ({ ...d, dayOfWeek: null }));
    expect(validateSplitEdit('Upper Lower', any)).toEqual([]);
  });

  it('needs a split name, a name for every day and at least one day', () => {
    expect(validateSplitEdit(' ', days)).toContain('Give the split a name.');
    expect(validateSplitEdit('X', [{ ...days[0], suffix: ' ' }])).toContain('Every day needs a name.');
    expect(validateSplitEdit('X', [])).toContain('A split needs at least one day. To remove it, use Delete Split.');
  });

  it('lets standalone workouts be emptied (no split to keep)', () => {
    expect(validateSplitEdit(null, [])).toEqual([]);
  });
});

describe('firstFreeWeekday', () => {
  it('finds the first unused weekday, or null when all are taken', () => {
    expect(firstFreeWeekday([{ dayOfWeek: 0 }, { dayOfWeek: 1 }])).toBe(2);
    expect(firstFreeWeekday([0, 1, 2, 3, 4, 5, 6].map(dayOfWeek => ({ dayOfWeek })))).toBeNull();
  });
});

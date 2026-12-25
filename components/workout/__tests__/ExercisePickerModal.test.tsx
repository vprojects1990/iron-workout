import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, within } from '@testing-library/react-native';
import { ExercisePickerModal } from '../ExercisePickerModal';

const mockBank = [
  { id: 'bb-bench', name: 'Bench Press', equipment: 'barbell', primaryMuscle: 'chest', isCustom: false },
  { id: 'db-bench', name: 'Bench Press', equipment: 'dumbbell', primaryMuscle: 'chest', isCustom: false },
  { id: 'ohp', name: 'Overhead Press', equipment: 'barbell', primaryMuscle: 'shoulders', isCustom: false },
  { id: 'custom-1', name: 'Landmine Press', equipment: 'barbell', primaryMuscle: 'shoulders', isCustom: true },
];

const mockCreate = jest.fn();
const mockAddLocal = jest.fn();

jest.mock('@/hooks/useWorkoutTemplates', () => {
  class CustomExerciseError extends Error {}
  return {
    useAllExercises: () => ({
      exercises: mockBank,
      loading: false,
      error: null,
      refetch: jest.fn(() => Promise.resolve()),
      addLocal: mockAddLocal,
    }),
    createCustomExercise: (...args: unknown[]) => mockCreate(...args),
    CustomExerciseError,
  };
});

jest.mock('@shopify/flash-list', () => {
  const { View } = require('react-native');
  return {
    FlashList: ({ data, renderItem }: any) => (
      <View>{data.map((item: any, index: number) => <View key={index}>{renderItem({ item, index })}</View>)}</View>
    ),
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const chain: Record<string, unknown> = {};
  ['enabled', 'hitSlop', 'activeOffsetX', 'failOffsetY', 'onStart', 'onUpdate', 'onEnd'].forEach(m => {
    chain[m] = () => chain;
  });
  return {
    Gesture: { Pan: () => chain },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

const mockSaveFavourite = jest.fn();
jest.mock('@/db/exerciseLibrary', () => ({
  readFavourites: () => new Set(),
  saveFavourite: (...args: unknown[]) => mockSaveFavourite(...args),
  readPerformance: async () => new Map([['bb-bench', '80 kg × 6']]),
}));
const mockRecentIds = jest.fn((_limit: number): string[] => []);
jest.mock('@/db/queries', () => ({ fetchRecentExerciseIds: (limit: number) => mockRecentIds(limit) }));

const renderPicker = () => {
  const onSelect = jest.fn();
  const utils = render(<ExercisePickerModal visible onClose={jest.fn()} onSelect={onSelect} />);
  return { ...utils, onSelect };
};

const search = (utils: ReturnType<typeof renderPicker>, text: string) =>
  fireEvent.changeText(utils.getByPlaceholderText('Search exercises...'), text);

beforeEach(() => {
  jest.restoreAllMocks();
  jest.requireMock('@/utils/errorLog').logError.mockClear();
  mockCreate.mockReset();
  mockAddLocal.mockReset();
  mockRecentIds.mockReset();
  mockRecentIds.mockReturnValue([]);
});

describe('Recent and forgiving search', () => {
  it('lists recently logged exercises first when just browsing, newest first', () => {
    mockRecentIds.mockReturnValue(['ohp', 'db-bench', 'gone']);
    const utils = renderPicker();
    expect(utils.getByText('Recent')).toBeTruthy();
    // In Recent and again in its muscle group
    expect(utils.getAllByText('Overhead Press')).toHaveLength(2);
    // Newest first: Overhead Press, then the dumbbell Bench Press, before the muscle groups
    const order = utils.getAllByText(/^(Recent|Overhead Press|Bench Press)$/).map(n => n.props.children);
    expect(order.slice(0, 3)).toEqual(['Recent', 'Overhead Press', 'Bench Press']);
  });

  it('hides Recent while searching', () => {
    mockRecentIds.mockReturnValue(['ohp']);
    const utils = renderPicker();
    search(utils, 'press');
    expect(utils.queryByText('Recent')).toBeNull();
  });

  it('shows no Recent group when nothing has been logged', () => {
    const utils = renderPicker();
    expect(utils.queryByText('Recent')).toBeNull();
  });

  it('finds exercises by short form and in any word order', () => {
    const utils = renderPicker();
    search(utils, 'ohp');
    expect(utils.getByText('Overhead Press')).toBeTruthy();
    search(utils, 'press db');
    expect(utils.getAllByText('Bench Press')).toHaveLength(1);
  });

  it('still works if the recent list cannot be read', () => {
    mockRecentIds.mockImplementation(() => {
      throw new Error('db busy');
    });
    const utils = renderPicker();
    expect(utils.getByText('Overhead Press')).toBeTruthy();
    expect(jest.requireMock('@/utils/errorLog').logError).toHaveBeenCalledWith('recent-exercises', expect.any(Error));
  });
});

describe('Create row', () => {
  it('shows "Create Exercise" for an empty search', () => {
    const utils = renderPicker();
    expect(utils.getByText('Create Exercise')).toBeTruthy();
  });

  it('offers to create the search text when no name matches exactly, even with other results', () => {
    const utils = renderPicker();
    search(utils, 'press');
    expect(utils.getByText('Overhead Press')).toBeTruthy();
    expect(utils.getByText('Create “press”')).toBeTruthy();
  });

  it('is still offered for an exact match, since other equipment is allowed', () => {
    const utils = renderPicker();
    search(utils, '  bench PRESS ');
    expect(utils.getByText('Create “bench PRESS”')).toBeTruthy();
  });

  it('is offered when nothing matches at all', () => {
    const utils = renderPicker();
    search(utils, 'zercher squat');
    expect(utils.queryByText('Bench Press')).toBeNull();
    expect(utils.getByText('Create “zercher squat”')).toBeTruthy();
  });

  it('survives restored rows with odd muscle or equipment strings', () => {
    mockBank.push({ id: 'custom-odd', name: 'Odd Lift', equipment: 'constructor', primaryMuscle: 'toString', isCustom: true });
    try {
      const utils = renderPicker();
      expect(utils.getByText('Odd Lift')).toBeTruthy();
      // Its section header and its filter chip
      expect(utils.getAllByText('toString')).toHaveLength(2);
      expect(utils.getByText('constructor')).toBeTruthy();
    } finally {
      mockBank.pop();
    }
  });

  it('marks custom exercises', () => {
    const utils = renderPicker();
    expect(utils.getAllByText('Custom')).toHaveLength(1);
  });
});

describe('Create form', () => {
  it('prefills the name from the search, title-cased', () => {
    const utils = renderPicker();
    search(utils, 'cable y raise');
    fireEvent.press(utils.getByText('Create “cable y raise”'));
    expect(utils.getByLabelText('Exercise name').props.value).toBe('Cable Y Raise');
  });

  it('keeps Create disabled until both a muscle and equipment are picked', () => {
    const utils = renderPicker();
    fireEvent.press(utils.getByText('Create Exercise'));
    fireEvent.changeText(utils.getByLabelText('Exercise name'), 'Cable Y Raise');

    const createButton = () => utils.getByRole('button', { name: 'Create' });
    expect(createButton().props.accessibilityState.disabled).toBe(true);
    fireEvent.press(utils.getByRole('radio', { name: 'Shoulders' }));
    expect(createButton().props.accessibilityState.disabled).toBe(true);
    fireEvent.press(utils.getByRole('radio', { name: 'Cable' }));
    expect(createButton().props.accessibilityState.disabled).toBe(false);
  });

  it('creates the exercise and selects it', () => {
    const created = { id: 'custom-new', name: 'Cable Y Raise', equipment: 'cable', primaryMuscle: 'shoulders', isCustom: true };
    mockCreate.mockReturnValue(created);
    const utils = renderPicker();
    fireEvent.press(utils.getByText('Create Exercise'));
    fireEvent.changeText(utils.getByLabelText('Exercise name'), 'Cable Y Raise');
    fireEvent.press(utils.getByRole('radio', { name: 'Shoulders' }));
    fireEvent.press(utils.getByRole('radio', { name: 'Cable' }));
    fireEvent.press(utils.getByRole('button', { name: 'Create' }));

    expect(mockCreate).toHaveBeenCalledWith({ name: 'Cable Y Raise', primaryMuscle: 'shoulders', equipment: 'cable' });
    expect(mockAddLocal).toHaveBeenCalledWith(created);
    expect(utils.onSelect).toHaveBeenCalledWith({
      id: 'custom-new',
      name: 'Cable Y Raise',
      equipment: 'cable',
      primaryMuscle: 'shoulders',
    });
  });
});

describe('Create failures', () => {
  const fillValid = (utils: ReturnType<typeof renderPicker>) => {
    fireEvent.press(utils.getByText('Create Exercise'));
    fireEvent.changeText(utils.getByLabelText('Exercise name'), 'Cable Y Raise');
    fireEvent.press(utils.getByRole('radio', { name: 'Shoulders' }));
    fireEvent.press(utils.getByRole('radio', { name: 'Cable' }));
  };

  it('shows the validation message from the database re-check under the name, without logging it', () => {
    const { CustomExerciseError } = jest.requireMock('@/hooks/useWorkoutTemplates');
    const { logError } = jest.requireMock('@/utils/errorLog');
    mockCreate.mockImplementation(() => {
      throw new CustomExerciseError('You already have Cable Y Raise (Cable)');
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const utils = renderPicker();
    fillValid(utils);
    fireEvent.press(utils.getByRole('button', { name: 'Create' }));

    expect(utils.getByText('You already have Cable Y Raise (Cable)')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
    expect(utils.onSelect).not.toHaveBeenCalled();
  });

  it('logs a database failure, alerts, and keeps the form filled so it can be retried', () => {
    const { logError } = jest.requireMock('@/utils/errorLog');
    const failure = new Error('disk I/O error');
    mockCreate.mockImplementationOnce(() => {
      throw failure;
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const utils = renderPicker();
    fillValid(utils);
    fireEvent.press(utils.getByRole('button', { name: 'Create' }));

    expect(logError).toHaveBeenCalledWith('create-exercise', failure);
    expect(alert).toHaveBeenCalledWith('Couldn’t save the exercise', 'Please try again.');
    expect(utils.getByLabelText('Exercise name').props.value).toBe('Cable Y Raise');

    // Retry works
    mockCreate.mockReturnValueOnce({ id: 'custom-x', name: 'Cable Y Raise', equipment: 'cable', primaryMuscle: 'shoulders', isCustom: true });
    fireEvent.press(utils.getByRole('button', { name: 'Create' }));
    expect(utils.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'custom-x' }));
  });
});

describe('Navigation and reset', () => {
  it('Back keeps the search text', () => {
    const utils = renderPicker();
    search(utils, 'lateral');
    fireEvent.press(utils.getByText('Create “lateral”'));
    fireEvent.press(utils.getByRole('button', { name: 'Back to exercises' }));
    expect(utils.getByPlaceholderText('Search exercises...').props.value).toBe('lateral');
  });

  it('starts fresh each time the sheet opens', () => {
    const onSelect = jest.fn();
    const utils = render(<ExercisePickerModal visible onClose={jest.fn()} onSelect={onSelect} />);
    fireEvent.changeText(utils.getByPlaceholderText('Search exercises...'), 'lateral');
    fireEvent.press(utils.getByText('Create “lateral”'));
    fireEvent.press(utils.getByRole('radio', { name: 'Chest' }));

    utils.rerender(<ExercisePickerModal visible={false} onClose={jest.fn()} onSelect={onSelect} />);
    utils.rerender(<ExercisePickerModal visible onClose={jest.fn()} onSelect={onSelect} />);

    expect(utils.getByPlaceholderText('Search exercises...').props.value).toBe('');
    // Back on the browse view; the (now hidden) form is cleared too
    expect(utils.getByText('Create Exercise')).toBeTruthy();
    const hidden = { includeHiddenElements: true };
    expect(utils.getByLabelText('Exercise name', hidden).props.value).toBe('');
    // Both the filter chip and the form's muscle chip are cleared
    for (const chip of utils.getAllByLabelText('Chest', hidden)) {
      expect(chip.props.accessibilityState.selected).toBe(false);
    }
  });
});

describe('Muscle filter', () => {
  const filter = (utils: ReturnType<typeof renderPicker>) => within(utils.getByLabelText('Filter by muscle'));
  const names = (utils: ReturnType<typeof renderPicker>) =>
    ['Bench Press', 'Overhead Press', 'Landmine Press'].filter(n => utils.queryAllByText(n).length > 0);

  it('offers All plus only the muscles that have exercises, in body order', () => {
    const utils = renderPicker();
    const chips = filter(utils).getAllByRole('radio').map(c => c.props.accessibilityLabel);
    expect(chips).toEqual(['All', 'Chest', 'Shoulders']);
    expect(filter(utils).getByRole('radio', { name: 'All' }).props.accessibilityState.selected).toBe(true);
  });

  it('shows only the chosen muscle, and tapping it again shows all', () => {
    const utils = renderPicker();
    fireEvent.press(filter(utils).getByRole('radio', { name: 'Shoulders' }));
    expect(names(utils)).toEqual(['Overhead Press', 'Landmine Press']);
    fireEvent.press(filter(utils).getByRole('radio', { name: 'Shoulders' }));
    expect(names(utils)).toEqual(['Bench Press', 'Overhead Press', 'Landmine Press']);
  });

  it('All clears the filter', () => {
    const utils = renderPicker();
    fireEvent.press(filter(utils).getByRole('radio', { name: 'Chest' }));
    expect(names(utils)).toEqual(['Bench Press']);
    fireEvent.press(filter(utils).getByRole('radio', { name: 'All' }));
    expect(names(utils)).toHaveLength(3);
  });

  it('works together with search', () => {
    const utils = renderPicker();
    fireEvent.press(filter(utils).getByRole('radio', { name: 'Shoulders' }));
    search(utils, 'land');
    expect(names(utils)).toEqual(['Landmine Press']);
    search(utils, 'bench');
    expect(names(utils)).toEqual([]);
    expect(utils.getByText('No shoulders exercises match “bench”')).toBeTruthy();
    expect(utils.getByText('Create “bench”')).toBeTruthy();
  });

  it('fills in the filtered muscle when creating', () => {
    const utils = renderPicker();
    fireEvent.press(filter(utils).getByRole('radio', { name: 'Shoulders' }));
    fireEvent.press(utils.getByText('Create Exercise'));
    expect(utils.getByRole('radio', { name: 'Shoulders' }).props.accessibilityState.selected).toBe(true);
  });

  it('leaves the muscle empty when creating from a muscle the form doesn’t offer', () => {
    mockBank.push({ id: 'odd', name: 'Odd Lift', equipment: 'barbell', primaryMuscle: 'neck', isCustom: true });
    try {
      const utils = renderPicker();
      fireEvent.press(filter(utils).getByRole('radio', { name: 'neck' }));
      fireEvent.press(utils.getByText('Create Exercise'));
      for (const chip of utils.getAllByRole('radio')) {
        expect(chip.props.accessibilityState.selected).toBe(false);
      }
    } finally {
      mockBank.pop();
    }
  });

  it('resets to All each time the sheet opens', () => {
    const onSelect = jest.fn();
    const utils = render(<ExercisePickerModal visible onClose={jest.fn()} onSelect={onSelect} />);
    const scoped = () => within(utils.getByLabelText('Filter by muscle'));
    fireEvent.press(scoped().getByRole('radio', { name: 'Chest' }));
    utils.rerender(<ExercisePickerModal visible={false} onClose={jest.fn()} onSelect={onSelect} />);
    utils.rerender(<ExercisePickerModal visible onClose={jest.fn()} onSelect={onSelect} />);
    expect(scoped().getByRole('radio', { name: 'All' }).props.accessibilityState.selected).toBe(true);
    expect(utils.queryAllByText('Overhead Press').length).toBeGreaterThan(0);
  });
});

describe('Duplicates', () => {
  it('points at existing exercises before equipment is picked, and "Use it" selects one', () => {
    const utils = renderPicker();
    fireEvent.press(utils.getByText('Create Exercise'));
    fireEvent.changeText(utils.getByLabelText('Exercise name'), 'bench press');

    expect(utils.getByText(/Bench Press \(Barbell\) already exists/)).toBeTruthy();
    expect(utils.getByText(/Bench Press \(Dumbbell\) already exists/)).toBeTruthy();

    fireEvent.press(utils.getByRole('button', { name: 'Use Bench Press, Dumbbell' }));
    expect(utils.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'db-bench' }));
  });

  it('blocks a duplicate of name and equipment, but allows other equipment', () => {
    const utils = renderPicker();
    fireEvent.press(utils.getByText('Create Exercise'));
    fireEvent.changeText(utils.getByLabelText('Exercise name'), 'Landmine press');
    fireEvent.press(utils.getByRole('radio', { name: 'Shoulders' }));
    fireEvent.press(utils.getByRole('radio', { name: 'Barbell' }));

    expect(utils.getByText(/You already have Landmine Press \(Barbell\)/)).toBeTruthy();
    expect(utils.getByRole('button', { name: 'Create' }).props.accessibilityState.disabled).toBe(true);

    fireEvent.press(utils.getByRole('radio', { name: 'Cable' }));
    expect(utils.queryByText(/You already have/)).toBeNull();
    expect(utils.getByRole('button', { name: 'Create' }).props.accessibilityState.disabled).toBe(false);
  });
});

describe('replacing an exercise', () => {
  it('shows the given title and starts on the replaced exercise\'s muscle', () => {
    const utils = render(
      <ExercisePickerModal visible onClose={jest.fn()} onSelect={jest.fn()} title="Replace Overhead Press" similarTo="ohp" />
    );
    expect(utils.getByText('Replace Overhead Press')).toBeTruthy();
    expect(utils.getByText('Landmine Press')).toBeTruthy();
    expect(utils.queryByText('Bench Press')).toBeNull();
  });

  it('defaults to Add Exercise with every muscle', () => {
    const utils = render(<ExercisePickerModal visible onClose={jest.fn()} onSelect={jest.fn()} />);
    expect(utils.getByText('Add Exercise')).toBeTruthy();
    expect(utils.getAllByText('Bench Press').length).toBeGreaterThan(0);
  });
});


describe('Library shortcuts', () => {
  it('stars a movement without selecting it and filters favourites', async () => {
    const ui = renderPicker();
    expect(await ui.findByText('Last · 80 kg × 6')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Favourite Bench Press, Barbell'));
    expect(mockSaveFavourite).toHaveBeenCalledWith('bb-bench', true);
    expect(ui.onSelect).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Favourites'));
    expect(ui.queryByLabelText('Bench Press, Dumbbell')).toBeNull();
    fireEvent.press(ui.getByLabelText('Unfavourite Bench Press, Barbell'));
    expect(ui.getByText(/Tap a star/)).toBeTruthy();
  });

  it('combines equipment and muscle filters and carries both into creation', () => {
    const ui = renderPicker();
    fireEvent.press(ui.getByLabelText('Equipment filters'));
    fireEvent.press(within(ui.getByLabelText('Filter by equipment')).getByLabelText('Dumbbell'));
    fireEvent.press(within(ui.getByLabelText('Filter by muscle')).getByLabelText('Chest'));
    expect(ui.queryByLabelText('Bench Press, Barbell')).toBeNull();
    expect(ui.getByLabelText('Bench Press, Dumbbell')).toBeTruthy();
    search(ui, 'press variation');
    fireEvent.press(ui.getByText('Create “press variation”'));
    expect(ui.getByRole('button', { name: 'Create' }).props.accessibilityState.disabled).toBe(false);
  });

  it('does not offer the original movement as its own replacement', () => {
    const ui = render(<ExercisePickerModal visible onClose={jest.fn()} onSelect={jest.fn()} similarTo="bb-bench" />);
    expect(ui.queryByLabelText('Bench Press, Barbell')).toBeNull();
    expect(ui.getByLabelText('Bench Press, Dumbbell')).toBeTruthy();
  });
});

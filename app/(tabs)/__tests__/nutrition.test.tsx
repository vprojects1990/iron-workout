import React from 'react';
import { View } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import NutritionScreen from '../nutrition';

// Mock all dependencies
const mockColors = {
  text: '#000',
  textSecondary: '#666',
  textTertiary: '#999',
  accent: '#E94560',
  card: '#FFF',
  background: '#F8F9FA',
  groupedBackground: '#F8F9FA',
  separator: '#E5E5EA',
  inputBackground: '#FFF',
  inputPlaceholder: '#8E8E93',
  primary: '#1A1A2E',
  error: '#E94560',
  buttonPrimary: '#E94560',
  buttonPrimaryText: '#FFF',
  buttonSecondary: '#F2F2F7',
  buttonSecondaryText: '#000',
  fillTertiary: '#F2F2F7',
  fillQuaternary: '#F7F7F9',
  systemBlue: '#007AFF',
  systemGreen: '#34C759',
  systemOrange: '#FF9500',
  macroFat: '#0A7C8C',
  textOnFill: '#FFFFFF',
  systemGray: '#8E8E93',
  systemGray4: '#D1D1D6',
};

jest.mock('@/components/Themed', () => {
  const { Text: RNText, View: RNView } = require('react-native');
  return {
    useColors: () => mockColors,
    Text: RNText,
    View: RNView,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    // Every chained gesture method returns the same object, as the real builder does
    Gesture: {
      Pan: () => {
        const chain: Record<string, unknown> = {};
        ['enabled', 'activeOffsetX', 'failOffsetY', 'onStart', 'onUpdate', 'onEnd'].forEach(m => {
          chain[m] = () => chain;
        });
        return chain;
      },
    },
    GestureDetector: ({ children }: any) => <View>{children}</View>,
    GestureHandlerRootView: ({ children }: any) => <View>{children}</View>,
  };
});

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: any) => <View {...props} />,
    Circle: (props: any) => <View {...props} />,
  };
});

jest.mock('@/utils/haptics', () => ({
  haptics: { press: jest.fn(), tap: jest.fn(), success: jest.fn(), selection: jest.fn(), warning: jest.fn() },
}));

jest.mock('@/utils/mealImage', () => ({
  pickMealPhoto: jest.fn(() => Promise.resolve(null)),
  saveMealPhoto: jest.fn(() => Promise.resolve('meal-123.jpg')),
  getMealPhotoUri: (f: string) => `file:///mock/${f}`,
  deleteMealPhoto: jest.fn(),
}));

const mockMealState: { loading: boolean; error: Error | null; meals: unknown[] } = { loading: false, error: null, meals: [] };
const mockAddMeal = jest.fn((_data: unknown) => Promise.resolve(true));
const mockDeleteMeal = jest.fn((_id: string) => Promise.resolve(true));
const mockUpdateTargets = jest.fn((_t: unknown) => Promise.resolve(true));
jest.mock('@/hooks/useMealTracking', () => ({
  useMealTracking: () => ({
    meals: mockMealState.meals,
    recentMeals: mockMealState.meals,
    targets: { id: 'default', calories: 2000, protein: 150, carbs: 250, fat: 65, updatedAt: new Date() },
    totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    weekSummary: [],
    loading: mockMealState.loading,
    error: mockMealState.error,
    addMeal: (d: unknown) => mockAddMeal(d),
    updateMeal: jest.fn(() => Promise.resolve(true)),
    deleteMeal: (id: string) => mockDeleteMeal(id),
    updateTargets: (t: unknown) => mockUpdateTargets(t),
    refetch: jest.fn(),
  }),
  computeMacroTotals: jest.fn(),
  getAdherenceStatus: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => cb(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));

describe('NutritionScreen', () => {
  afterEach(() => {
    mockMealState.loading = false;
    mockMealState.error = null;
    mockMealState.meals = [];
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('saving', () => {
    const { Alert } = require('react-native');
    const { haptics } = require('@/utils/haptics');

    const openTargets = (utils: ReturnType<typeof render>) => fireEvent.press(utils.getByTestId('targets-settings'));

    it('closes the targets sheet after a confirmed save, with the success haptic', async () => {
      const alert = jest.spyOn(Alert, 'alert');
      const utils = render(<NutritionScreen />);
      openTargets(utils);
      fireEvent.press(utils.getByRole('button', { name: 'Save Targets' }));
      await waitFor(() => expect(mockUpdateTargets).toHaveBeenCalled());
      await waitFor(() => expect(utils.queryByText('Daily Macro Targets')).toBeNull());
      expect(haptics.success).toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
    });

    it('keeps the targets sheet open and says so when the save fails', async () => {
      mockUpdateTargets.mockResolvedValueOnce(false);
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const utils = render(<NutritionScreen />);
      openTargets(utils);
      fireEvent.press(utils.getByRole('button', { name: 'Save Targets' }));
      await waitFor(() => expect(alert).toHaveBeenCalledWith('Couldn’t save your targets', expect.any(String)));
      expect(utils.getByText('Daily Macro Targets')).toBeTruthy();
      expect(haptics.success).not.toHaveBeenCalled();
    });

    it('keeps the meal sheet open with what you typed when adding a meal fails', async () => {
      mockAddMeal.mockResolvedValueOnce(false);
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const utils = render(<NutritionScreen />);
      fireEvent.press(utils.getByText('Log a Meal'));
      fireEvent.changeText(utils.getByLabelText('Meal name'), 'Oats');
      fireEvent.changeText(utils.getByLabelText('Calories'), '350');
      fireEvent.press(utils.getByTestId('save-meal'));
      await waitFor(() => expect(alert).toHaveBeenCalledWith('Couldn’t save the meal', expect.any(String)));
      expect(utils.getByLabelText('Meal name').props.value).toBe('Oats');
    });

    it('asks before deleting a meal, and only deletes on Delete', async () => {
      mockMealState.meals = [
        { id: 'm1', date: '2026-12-07', name: 'Oats', calories: 350, protein: 12, carbs: 60, fat: 6, photoFilename: null, createdAt: new Date() },
      ];
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const utils = render(<NutritionScreen />);
      fireEvent.press(utils.getByLabelText('Delete Oats'));
      expect(alert).toHaveBeenCalledWith('Delete Oats?', expect.any(String), expect.any(Array));
      const buttons = alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
      buttons.find(b => b.text === 'Cancel')?.onPress?.();
      expect(mockDeleteMeal).not.toHaveBeenCalled();
      buttons.find(b => b.text === 'Delete')?.onPress?.();
      await waitFor(() => expect(mockDeleteMeal).toHaveBeenCalledWith('m1'));
    });
  });

  it('reviews a duplicate and saves changes as a new entry', async () => {
    const meal = { id: 'original', name: 'Lunch', calories: 400, protein: 30, fat: 20, carbs: 25 };
    mockMealState.meals = [meal];
    const ui = render(<NutritionScreen />);
    fireEvent.press(ui.getByLabelText('Duplicate Lunch'));
    expect(ui.getByLabelText('Meal name').props.value).toBe('Lunch');
    fireEvent.changeText(ui.getByLabelText('Calories'), '500');
    fireEvent.press(ui.getByTestId('save-meal'));
    await waitFor(() => expect(mockAddMeal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Lunch', calories: 500 })));
    expect(meal.calories).toBe(400);
  });

  it('quick logs a recent meal from the add sheet', async () => {
    const meal = { id: 'original', name: 'Lunch', calories: 400, protein: 30, fat: 20, carbs: 25 };
    mockMealState.meals = [meal];
    const ui = render(<NutritionScreen />);
    fireEvent.press(ui.getByText('Log a Meal'));
    fireEvent.press(ui.getByLabelText('Log Lunch, 400 kcal, Today'));
    await waitFor(() => expect(mockAddMeal).toHaveBeenCalledWith(meal));
  });

  it('shows placeholders on the first load, then the meals (never "No meals" while loading)', () => {
    mockMealState.loading = true;
    const utils = render(<NutritionScreen />);
    expect(utils.getByLabelText('Loading')).toBeTruthy();
    expect(utils.queryByText('No meals logged')).toBeNull();
    mockMealState.loading = false;
    utils.rerender(<NutritionScreen />);
    expect(utils.queryByLabelText('Loading')).toBeNull();
    expect(utils.getByText('No meals logged')).toBeTruthy();
  });

  it('says the meals couldn’t load, rather than that there are none', () => {
    mockMealState.error = new Error('db');
    const utils = render(<NutritionScreen />);
    expect(utils.getByText('Couldn’t load your meals')).toBeTruthy();
    expect(utils.queryByText('No meals logged')).toBeNull();
  });

  it('offers Log a Meal in the empty state for today', () => {
    const ui = render(<NutritionScreen />);
    expect(ui.getByText('Log a Meal')).toBeTruthy();
    expect(ui.getAllByText('Log a Meal')).toHaveLength(1);
  });

  it('renders without crashing', () => {
    const { getByText } = render(<NutritionScreen />);
    expect(getByText('Nutrition')).toBeTruthy();
  });

  it('renders the DaySelector', () => {
    const { getAllByTestId } = render(<NutritionScreen />);
    const dayButtons = getAllByTestId(/^day-button-/);
    expect(dayButtons).toHaveLength(7);
  });

  it('renders DailyNutrition with labels', () => {
    const { getByText } = render(<NutritionScreen />);
    expect(getByText('Calories')).toBeTruthy();
    expect(getByText('Protein')).toBeTruthy();
  });

  it('shows empty state when no meals', () => {
    const { getByText } = render(<NutritionScreen />);
    expect(getByText('No meals logged')).toBeTruthy();
  });

  it('keeps one labelled action once a meal is logged', () => {
    mockMealState.meals = [{ id: '1', name: 'Lunch', calories: 400, protein: 30, fat: 20, carbs: 25 }];
    const ui = render(<NutritionScreen />);
    expect(ui.getAllByText('Log a Meal')).toHaveLength(1);
  });

  it('opens meal form from the labelled action', () => {
    mockMealState.meals = [{ id: '1', name: 'Lunch', calories: 400, protein: 30, fat: 20, carbs: 25 }];
    const { getByText, getByLabelText } = render(<NutritionScreen />);
    fireEvent.press(getByText('Log a Meal'));
    expect(getByLabelText('Meal name')).toBeTruthy();
  });

  it('renders settings gear icon', () => {
    const { getByTestId } = render(<NutritionScreen />);
    expect(getByTestId('targets-settings')).toBeTruthy();
  });
});

import { searchErrorMessage } from '../useFoodSearch';

jest.mock('@/utils/foodSearch', () => ({
  searchFoods: jest.fn(),
  OFFLINE_NO_CACHE: 'No internet connection and no cached results',
}));

describe('searchErrorMessage', () => {
  it('explains being offline with nothing saved', () => {
    expect(searchErrorMessage(new Error('No internet connection and no cached results'))).toBe(
      'No internet connection, and nothing saved for this search yet'
    );
  });

  it('never shows raw technical text', () => {
    for (const raw of ['USDA API error: 503', 'USDA API key not configured', 'Failed query: select … params: oats', 'x']) {
      expect(searchErrorMessage(new Error(raw))).toBe('Food search isn’t working right now');
    }
    expect(searchErrorMessage('not an error')).toBe('Food search isn’t working right now');
  });
});

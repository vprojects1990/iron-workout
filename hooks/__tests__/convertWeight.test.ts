import { convertWeight, convertToKg } from '@/hooks/useSettings';

describe('convertWeight', () => {
  it('returns kg value unchanged when unit is kg', () => {
    expect(convertWeight(100, 'kg')).toBe(100);
  });

  it('converts kg to lbs', () => {
    expect(convertWeight(100, 'lbs')).toBe(220.5);
  });

  it('converts small kg to lbs', () => {
    expect(convertWeight(1, 'lbs')).toBe(2.2);
  });

  it('handles zero', () => {
    expect(convertWeight(0, 'kg')).toBe(0);
    expect(convertWeight(0, 'lbs')).toBe(0);
  });

  it('rounds to one decimal place for lbs', () => {
    // 45 * 2.20462 = 99.2079 → should round to 99.2
    expect(convertWeight(45, 'lbs')).toBe(99.2);
  });
});

describe('convertToKg', () => {
  it('returns kg value unchanged when unit is kg', () => {
    expect(convertToKg(100, 'kg')).toBe(100);
  });

  it('converts lbs to kg', () => {
    expect(convertToKg(220.5, 'lbs')).toBeCloseTo(100.017, 3);
  });

  it('converts small lbs to kg', () => {
    expect(convertToKg(2.2, 'lbs')).toBeCloseTo(0.998, 3);
  });

  it('round-trips typical lbs values exactly', () => {
    for (const lbs of [5, 45, 135, 185.5, 225, 315, 405.5]) {
      expect(convertWeight(convertToKg(lbs, 'lbs'), 'lbs')).toBe(lbs);
    }
  });

  it('handles zero', () => {
    expect(convertToKg(0, 'kg')).toBe(0);
    expect(convertToKg(0, 'lbs')).toBe(0);
  });

  it('rounds to three decimal places for lbs conversion', () => {
    // 100 / 2.20462 = 45.35929... → 45.359
    expect(convertToKg(100, 'lbs')).toBe(45.359);
  });
});

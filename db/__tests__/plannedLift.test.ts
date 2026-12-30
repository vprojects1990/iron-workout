jest.mock('@/db', () => ({ db: {} }));
import { replacePlannedLift } from '../sessionEdits';

function fixture(changes = 1) {
  const write = jest.fn(() => ({ changes }));
  const chain = {
    all: () => [{ id: 'slot', exerciseId: 'bench' }, { id: 'second', exerciseId: 'row' }],
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    run: write,
  };
  const transaction = jest.fn(callback => callback(chain));
  const swap = (to: string, from = 'bench') =>
    replacePlannedLift('session', 'template', 'slot', from, to, {}, 'snapshot', { transaction });
  return { swap, transaction, chain, write };
}

test('saves the session snapshot and changes only the exercise in the plan in one transaction', () => {
  const { swap, transaction, chain } = fixture();
  swap('fly');
  expect(transaction).toHaveBeenCalledTimes(1);
  expect(chain.set.mock.calls).toEqual([[{ sessionState: 'snapshot', exerciseSwaps: null }], [{ exerciseId: 'fly' }]]);
});
test('stale slots and duplicate lifts are refused before any writes', () => {
  const { swap, write } = fixture();
  expect(() => swap('fly', 'changed')).toThrow();
  expect(() => swap('row')).toThrow();
  expect(write).not.toHaveBeenCalled();
});
test('a session that has ended cannot update the plan', () => {
  const { swap, write } = fixture(0);
  expect(() => swap('fly')).toThrow('no longer active');
  expect(write).toHaveBeenCalledTimes(1);
});

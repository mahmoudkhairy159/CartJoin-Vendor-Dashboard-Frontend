import { formatCount } from './format-count';

describe('formatCount', () => {
  it('groups large counts with Latin digits', () => {
    expect(formatCount(128450)).toBe('128,450');
    expect(formatCount(7)).toBe('7');
    expect(formatCount(0)).toBe('0');
  });

  it('passes non-finite values through untouched', () => {
    expect(formatCount(Number.NaN)).toBe('NaN');
  });
});

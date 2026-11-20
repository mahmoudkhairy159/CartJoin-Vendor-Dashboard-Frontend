import { maskAccountReference } from './mask-account-reference';

describe('maskAccountReference', () => {
  it('shows only the last four characters in the bullet-tail shape', () => {
    expect(maskAccountReference('EG93-1234-5678-9012')).toBe('•••• 9012');
    expect(maskAccountReference('ACCT-9911')).toBe('•••• 9911');
    expect(maskAccountReference('12345678')).toBe('•••• 5678');
  });

  it('masks entirely when nothing beyond four characters exists', () => {
    // Revealing a 4-char value wholesale would defeat the mask.
    expect(maskAccountReference('1234')).toBe('••••••');
    expect(maskAccountReference('ab')).toBe('••••••');
  });

  it('never renders the full reference for whitespace-padded input', () => {
    expect(maskAccountReference('  secret-7777  ')).toBe('•••• 7777');
    expect(maskAccountReference('   ')).toBe('••••');
  });

  it('degrades to the bare bullet prefix for blank values', () => {
    expect(maskAccountReference('')).toBe('••••');
    expect(maskAccountReference(null)).toBe('••••');
    expect(maskAccountReference(undefined)).toBe('••••');
  });
});

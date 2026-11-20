import { TestBed } from '@angular/core/testing';

import { MoneyPipe, formatMoney } from './money.pipe';

describe('MoneyPipe', () => {
  it('groups digits and pins two decimals without changing the value', () => {
    expect(formatMoney('1234.5', 'en')).toBe('1,234.50');
    expect(formatMoney('0.00', 'en')).toBe('0.00');
    expect(formatMoney('-75', 'en')).toBe('-75.00');
    expect(formatMoney(1999.99, 'en')).toBe('1,999.99');
  });

  it('keeps Latin digits under the Arabic locale', () => {
    expect(formatMoney('1234.50', 'ar')).toMatch(/1[,٬]234[.٫]50/);
    expect(formatMoney('1234.50', 'ar')).not.toMatch(/[٠-٩]/);
  });

  it('appends a currency code when one is given', () => {
    expect(formatMoney('10', 'en', 'EGP')).toBe('10.00 EGP');
    expect(formatMoney('10', 'en', '  ')).toBe('10.00');
    expect(formatMoney('10', 'en', null)).toBe('10.00');
  });

  // Fraction digits follow the currency, not a hardcoded 2 — ISO defaults
  // through Intl (JPY is 0-decimal, KWD is 3-decimal, EGP/USD stay 2).
  it('takes the fraction digits from the currency code', () => {
    expect(formatMoney('10', 'en', 'JPY')).toBe('10 JPY');
    expect(formatMoney('1.5', 'en', 'KWD')).toBe('1.500 KWD');
    expect(formatMoney('1234.56', 'en', 'USD')).toBe('1,234.56 USD');
  });

  it('keeps the two-decimal pin for unknown currency codes', () => {
    expect(formatMoney('10', 'en', 'FAKE')).toBe('10.00 FAKE');
  });

  it('returns the placeholder for blank or non-decimal input', () => {
    expect(formatMoney(null, 'en')).toBe('—');
    expect(formatMoney(undefined, 'en')).toBe('—');
    expect(formatMoney('', 'en')).toBe('—');
    expect(formatMoney('abc', 'en')).toBe('—');
    expect(formatMoney('1,000', 'en', null, 'n/a')).toBe('n/a');
  });

  it('formats through the injected LOCALE_ID', () => {
    TestBed.configureTestingModule({});
    const pipe = TestBed.runInInjectionContext(() => new MoneyPipe());
    expect(pipe.transform('2500')).toBe('2,500.00');
  });
});

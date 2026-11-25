import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/**
 * Display formatting for backend money strings.
 *
 * Money is a `DECIMAL` string end-to-end and is never summed here; this pipe
 * only adds locale digit grouping and optionally appends a currency code:
 * `"1234.5"` → `"1,234.50"`, or `"1,234.50 EGP"`.
 *
 * The fraction digits follow the CURRENCY, not a hardcoded 2: when a code is
 * supplied, its ISO defaults apply through `Intl` (JPY → 0, KWD → 3, EGP →
 * 2). Without a code the previous 2-decimal pin holds, so legacy call sites
 * and unknown codes keep rendering exactly as before.
 *
 * Digits are always Latin (`numberingSystem: 'latn'`), so an Arabic operator
 * reads the same figures the API, the invoice PDF and the payment gateway
 * show. The caller wraps the output in `<bdi dir="ltr">` as before.
 *
 * Anything that is not a plain decimal — blank, `null`, `"abc"` — returns the
 * `empty` placeholder rather than `NaN`, and a value that the backend sent
 * with a sign keeps it.
 */
@Pipe({
  name: 'money',
  standalone: true,
  pure: true,
})
export class MoneyPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(
    value: string | number | null | undefined,
    currencyCode?: string | null,
    empty = '—',
  ): string {
    return formatMoney(value, this.locale, currencyCode, empty);
  }
}

const DECIMAL = /^[+-]?\d+(?:\.\d+)?$/;
/** Fallback scale while the platform's money columns stay DECIMAL(…,2). */
const FALLBACK_FRACTION_DIGITS = 2;

export function formatMoney(
  value: string | number | null | undefined,
  locale: string,
  currencyCode?: string | null,
  empty = '—',
): string {
  if (value === null || value === undefined) {
    return empty;
  }

  const raw = typeof value === 'number' ? String(value) : value.trim();
  if (raw === '' || !DECIMAL.test(raw)) {
    return empty;
  }

  const code = currencyCode?.trim();
  const fractionDigits = code ? currencyFractionDigits(locale, code) : FALLBACK_FRACTION_DIGITS;

  // Keep the backend decimal as text so large amounts retain every digit.
  const sign = raw[0] === '-' ? '-' : '';
  const unsigned = /^[+-]/.test(raw) ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = fraction.padEnd(fractionDigits, '0');
  const formatted = `${sign}${grouped}${decimals ? `.${decimals}` : ''}`;

  return code ? `${formatted} ${code}` : formatted;
}

/**
 * The currency's own fraction digits, per ISO 4217 via `Intl` — resolved in
 * the display locale, pinned so min === max. An unknown or invalid code falls
 * back to the 2-decimal house scale rather than throwing.
 */
function currencyFractionDigits(locale: string, code: string): number {
  try {
    const resolved = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
    }).resolvedOptions();
    return resolved.maximumFractionDigits ?? FALLBACK_FRACTION_DIGITS;
  } catch {
    return FALLBACK_FRACTION_DIGITS;
  }
}

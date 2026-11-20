/**
 * Integer counts with digit grouping in Latin digits ("128450" → "128,450"),
 * matching `formatMoney`: an Arabic operator reads the same figures the API,
 * the invoice and the payment gateway show. Non-finite input passes through
 * as its string form so a caller's own placeholder logic still applies.
 */
const COUNT_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatCount(value: number): string {
  return Number.isFinite(value) ? COUNT_FORMAT.format(value) : String(value);
}

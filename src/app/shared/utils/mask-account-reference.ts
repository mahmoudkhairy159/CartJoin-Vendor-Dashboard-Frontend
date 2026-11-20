/**
 * Masks a sensitive account reference down to its last four characters, in the
 * `•••• 1234` shape payment statements use.
 *
 * The full `external_account_reference` (bank account / IBAN-style value) is
 * PII: any vendor role with read access to payout accounts can open the list,
 * so the render path shows only the tail. Values of four characters or fewer
 * reveal nothing — they mask entirely — and a blank input masks to the bare
 * bullet prefix.
 */
export function maskAccountReference(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) {
    return '••••';
  }
  if (trimmed.length <= 4) {
    return '••••••';
  }
  return `•••• ${trimmed.slice(-4)}`;
}

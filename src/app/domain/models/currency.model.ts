import { TranslationMap } from '@shared/utils/translations';

export interface CurrencyTranslationFields {
  name: string | null;
}

export type CurrencyTranslations = TranslationMap<CurrencyTranslationFields>;

export interface CurrencyTranslationRow {
  id?: number;
  currency_id?: number;
  locale: string;
  name: string | null;
}

/**
 * The currency embed that rides along with a money-bearing resource
 * (`order`, `refund`, `settlement`, `settlement line`, `payout`).
 *
 * It is `whenLoaded` on the backend, so it is **absent** rather than null when
 * the relation was not eager-loaded — read it defensively and fall back to the
 * bare `currency_id` the resource always carries. It exists so a figure can be
 * rendered with its code (`"1,234.50 EGP"`) instead of being a bare number
 * whose unit the reader has to guess.
 */
export interface MoneyCurrency {
  id: number;
  name: string | null;
  code: string;
  symbol: string | null;
}

export interface CurrencyListItem {
  id: number;
  name: string;
  code: string;
  symbol: string | null;
  exchange_rate: string | null;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string;
}

export interface CurrencyAdminRelation {
  id?: number;
  name?: string | null;
  username?: string | null;
  email?: string | null;
}

export interface CurrencyDetail extends CurrencyListItem {
  translations: CurrencyTranslations | readonly CurrencyTranslationRow[];
  created_by: number | null;
  updated_by: number | null;
  created_by_admin?: CurrencyAdminRelation | null;
  updated_by_admin?: CurrencyAdminRelation | null;
}

import { Signal, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';

interface CurrencyRecord {
  currency_id: number | null;
  currency?: { code: string | null } | null;
}

/** Resolve missing currency embeds through the existing shared lookup, without guessing. */
export function currencyCodeForRecord(record: () => CurrencyRecord | null): Signal<string | null> {
  const lookup = inject(CurrencyLookupService);
  const lookupId = computed(() => {
    const current = record();
    return current?.currency?.code?.trim() ? null : (current?.currency_id ?? null);
  });
  const cached = toSignal(
    toObservable(lookupId).pipe(
      distinctUntilChanged(),
      switchMap((id) =>
        id === null
          ? of(null)
          : lookup.codes().pipe(
              map((codes) => ({ id, code: codes.get(id)?.trim() || null })),
              catchError(() => of(null)),
            ),
      ),
    ),
    { initialValue: null },
  );

  return computed(() => {
    const current = record();
    const resolved = cached();
    return (
      current?.currency?.code?.trim() ||
      (resolved?.id === current?.currency_id ? resolved?.code : null) ||
      null
    );
  });
}

import { Injectable, inject } from '@angular/core';
import { ReferenceCache } from '@cartjoin/dashboard-core/reference-cache';
import { Observable, map } from 'rxjs';

import { ReferenceScope } from '@core/api/reference-scope.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CurrencyDropdownQuery } from '../models/currency-filters.model';
import { CurrenciesApiService } from './currencies-api.service';

@Injectable({ providedIn: 'root' })
export class CurrencyLookupService {
  private readonly api = inject(CurrenciesApiService);
  private readonly reference = inject(ReferenceScope);
  private readonly cache = inject(ReferenceCache);

  currencies(query: CurrencyDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    if (query.search) {
      return this.api.dropdown(query);
    }

    return this.cache.read({
      domain: 'currencies',
      scope: this.reference.scope(),
      locale: this.reference.locale(),
      params: { representation: 'options', isActive: query.isActive, per_page: query.per_page },
    }, () => this.api.dropdown(query));
  }

  activeCurrencies(
    query: Omit<CurrencyDropdownQuery, 'isActive'> = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.currencies({ ...query, isActive: 1 });
  }

  invalidate(): void {
    this.cache.invalidate('currencies');
  }

  /**
   * Cached id → ISO-code map of the active currencies (e.g. for inline money
   * suffixes).
   */
  codes(): Observable<ReadonlyMap<number, string>> {
    return this.cache.read({
      domain: 'currencies',
      scope: this.reference.scope(),
      locale: this.reference.locale(),
      params: { representation: 'iso-codes' },
    }, () => this.api.listRecords({ isActive: 1, per_page: 100 })).pipe(
      map((page) => {
        const map = new Map<number, string>();
        for (const item of page?.items ?? []) {
          map.set(item.id, item.code);
        }
        return map as ReadonlyMap<number, string>;
      }),
    );
  }
}

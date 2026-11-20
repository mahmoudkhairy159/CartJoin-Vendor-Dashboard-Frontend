import { Injectable, inject } from '@angular/core';
import { ReferenceCache } from '@cartjoin/dashboard-core/reference-cache';
import { Observable, map } from 'rxjs';

import { ReferenceScope } from '@core/api/reference-scope.service';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CitiesApiService } from './cities-api.service';
import { CountriesApiService } from './countries-api.service';
import { GeoDropdownQuery } from './geo-api.service';
import { StatesApiService } from './states-api.service';

/**
 * The one method {@link GeoLookupService.feed} needs from a level's API
 * service. Structural rather than the concrete class so the cache does not have
 * to name three generic parameters it never uses.
 */
interface GeoDropdownSource {
  dropdown(query: GeoDropdownQuery): Observable<Paginated<DropdownOption> | undefined>;
}

/**
 * The one place geography option feeds are cached.
 *
 * The reference feed is keyed by workspace, language, level and parent.
 * Search requests and their private session context bypass the cache.
 */
@Injectable({ providedIn: 'root' })
export class GeoLookupService {
  private readonly countriesApi = inject(CountriesApiService);
  private readonly statesApi = inject(StatesApiService);
  private readonly citiesApi = inject(CitiesApiService);
  private readonly reference = inject(ReferenceScope);
  private readonly cache = inject(ReferenceCache);

  /** Country options, optionally narrowed by a server-side search. */
  countries(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('country', this.countriesApi, query);
  }

  /**
   * State options for one country. Passing no `countryId` returns every state,
   * which is what the states *list* filter wants; the cascading form control
   * always supplies one.
   */
  states(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('state', this.statesApi, query);
  }

  /** City options, narrowed by `stateId` (preferred) or `countryId`. */
  cities(query: GeoDropdownQuery = {}): Observable<Paginated<DropdownOption> | undefined> {
    return this.feed('city', this.citiesApi, query);
  }

  option(level: 'country' | 'state' | 'city', id: number): Observable<DropdownOption | undefined> {
    const api = { country: this.countriesApi, state: this.statesApi, city: this.citiesApi }[level];
    return this.cache.read({
      domain: 'geography',
      scope: this.reference.scope(),
      locale: this.reference.locale(),
      params: { level, id },
    }, () => api.show(id)).pipe(map((row) => row ? { id: row.id, name: row.name } : undefined));
  }

  /**
   * Drops every cached feed.
   *
   * Called when the interface language changes: `name` is resolved from
   * `Accept-Language`, so an Arabic screen must not be served the English
   * names cached a moment earlier.
   *
   * There is no per-level invalidation and no child-count helper here, unlike
   * the platform admin surface this was ported from: geography is read-only on
   * this guard, so nothing a tenant admin does can invalidate a feed or
   * cascade-delete a parent.
   */
  invalidateAll(): void {
    this.cache.invalidate('geography');
  }

  private feed(
    level: 'country' | 'state' | 'city',
    api: GeoDropdownSource,
    query: GeoDropdownQuery,
  ): Observable<Paginated<DropdownOption> | undefined> {
    // A searched feed is a narrowing of a list, not reference data.
    if (query.search) {
      return api.dropdown(query);
    }

    // `per_page` belongs in the key: a caller asking for a wider page than the
    // one already cached must not be handed the narrower answer. Resolving a
    // stored id to its label does exactly that, and silently receiving the
    // cached 100 rows is why a country outside them rendered as a bare id.
    return this.cache.read({
      domain: 'geography',
      scope: this.reference.scope(),
      locale: this.reference.locale(),
      params: { level, countryId: query.countryId, stateId: query.stateId, per_page: query.per_page },
    }, () => api.dropdown(query));
  }
}

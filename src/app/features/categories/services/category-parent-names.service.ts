import { Injectable, computed, inject, signal } from '@angular/core';
import { map, shareReplay } from 'rxjs';

import { CategoriesApiService } from './categories-api.service';

const EMPTY_MAP: ReadonlyMap<number, string> = new Map();

/**
 * id → translated name for the workspace's active categories, fetched once
 * per session and shared by the category pages.
 *
 * Category payloads occasionally lack the `parent` object — older deployed
 * backend builds and `tree` payloads — so the category list/detail pages fall
 * back to this index to render a readable parent label instead of a bare
 * `#id`. Categories beyond the first index page (per_page 200) degrade to the
 * fallback until the backend supplies the parent object itself.
 */
@Injectable({ providedIn: 'root' })
export class CategoryParentNamesService {
  private readonly api = inject(CategoriesApiService);

  private readonly names = signal<ReadonlyMap<number, string>>(EMPTY_MAP);
  private loaded = false;

  /** Names resolved so far — fills in once the index request completes. */
  readonly parentNames = computed<ReadonlyMap<number, string>>(() => this.names());

  /** Kicks off the one-shot index fetch; safe to call repeatedly. */
  load(): void {
    if (this.loaded) {
      return;
    }
    this.loaded = true;
    this.api
      .list({ per_page: 200 })
      .pipe(
        map((page) => new Map((page?.items ?? []).map((category) => [category.id, category.name] as const))),
        shareReplay(1),
      )
      .subscribe({
        next: (names) => this.names.set(names),
        error: () => {
          // Allow a later load() to retry after a failed request.
          this.loaded = false;
        },
      });
  }
}

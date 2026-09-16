import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Tag } from '../models/tag.model';

export interface TagListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  isActive?: 0 | 1;
}

/**
 * Platform-wide tags — `Modules/Core/routes/vendor-api.php`
 * (`Modules/Core/App/Http/Controllers/Vendor/TagController`), gated by
 * `vendorPermission:vendor.tags.show`. List-only: no `show` route exists on
 * this guard. Not tenant-scoped.
 *
 * **Reusable reference-data service**, ready for a future product tag picker
 * to consume — see this feature's handoff note (`src/app/features/products/**`
 * was out of scope to wire directly).
 */
@Injectable({ providedIn: 'root' })
export class TagsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'tags';

  list(query: TagListQuery = {}): Observable<Paginated<Tag> | undefined> {
    return this.api.get<Paginated<Tag>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        isActive: query.isActive,
      }),
    });
  }
}

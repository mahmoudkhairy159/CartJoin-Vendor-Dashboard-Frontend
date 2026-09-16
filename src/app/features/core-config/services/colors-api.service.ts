import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Color } from '../models/color.model';

export interface ColorListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  title?: string;
  code?: string;
}

/**
 * Platform-wide colors — `Modules/Core/routes/vendor-api.php`
 * (`Modules/Core/App/Http/Controllers/Vendor/ColorController`), gated by
 * `vendorPermission:vendor.colors.show`. Not tenant-scoped: every vendor sees
 * the same catalogue.
 *
 * **Reusable reference-data service**, ready for a future product
 * variant/attribute form to consume as a color picker — see this feature's
 * README-equivalent note in the handoff report; `src/app/features/products/**`
 * was out of scope to wire directly (owned by a parallel work stream).
 */
@Injectable({ providedIn: 'root' })
export class ColorsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'colors';

  list(query: ColorListQuery = {}): Observable<Paginated<Color> | undefined> {
    return this.api.get<Paginated<Color>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        title: query.title,
        code: query.code,
      }),
    });
  }

  show(id: number): Observable<Color | undefined> {
    return this.api.get<Color>(`${this.resourcePath}/${id}`);
  }
}

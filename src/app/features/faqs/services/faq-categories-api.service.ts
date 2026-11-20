import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { FaqCategory } from '../models/faq.model';

export interface FaqCategoryListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * FAQ categories — `Modules/Faqs/routes/vendor-api.php`
 * (`Modules/Faqs/App/Http/Controllers/Vendor/FaqCategoryController`).
 * Read-only, gated by `vendorPermission:faq-categories.show`.
 */
@Injectable({ providedIn: 'root' })
export class FaqCategoriesApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'faq-categories';

  list(query: FaqCategoryListQuery = {}): Observable<Paginated<FaqCategory> | undefined> {
    return this.api.get<Paginated<FaqCategory>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
      }),
    });
  }

  show(id: number): Observable<FaqCategory | undefined> {
    return this.api.get<FaqCategory>(`${this.resourcePath}/${id}`);
  }
}

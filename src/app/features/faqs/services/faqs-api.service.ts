import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Faq } from '../models/faq.model';

export interface FaqListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  faqCategoryId?: number;
}

/**
 * FAQs — `Modules/Faqs/routes/vendor-api.php`
 * (`Modules/Faqs/App/Http/Controllers/Vendor/FaqController`). Read-only,
 * gated by `vendorPermission:faqs.show` on both `index` and `show`.
 */
@Injectable({ providedIn: 'root' })
export class FaqsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'faqs';

  list(query: FaqListQuery = {}): Observable<Paginated<Faq> | undefined> {
    return this.api.get<Paginated<Faq>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        faqCategoryId: query.faqCategoryId,
      }),
    });
  }

  show(id: number): Observable<Faq | undefined> {
    return this.api.get<Faq>(`${this.resourcePath}/${id}`);
  }
}

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { Invoice } from '../models/invoice.model';

export interface InvoiceListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: InvoiceStatus;
}

/**
 * Invoices, from `Modules/Invoice/routes/vendor-api.php`.
 *
 * Pure read: `GET /invoices` is the only route this guard exposes at all — no
 * show/detail route, no PDF download endpoint. Hand-written against
 * `ApiClient` directly rather than `CrudApiService`, since there is only one
 * verb to wrap.
 */
@Injectable({ providedIn: 'root' })
export class InvoicesApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'invoices';

  list(query: InvoiceListQuery = {}): Observable<Paginated<Invoice> | undefined> {
    return this.api.get<Paginated<Invoice>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
      }),
    });
  }
}

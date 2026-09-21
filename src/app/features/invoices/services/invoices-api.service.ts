import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { rangeQueryParams } from '@shared/utils/list-query';
import { Invoice, InvoiceDetail } from '../models/invoice.model';

export interface InvoiceListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: InvoiceStatus;
  /**
   * `InvoiceFilter::issuedAtRange()` on `issued_at`. Declared in
   * `INVOICE_FILTER_SPEC`, so it round-trips through the URL and arrives here
   * from `ListPageController`.
   */
  issuedAtRange?: readonly [string, string];
}

/**
 * Invoices, from `Modules/Invoice/routes/vendor-api.php`: `GET /invoices` and
 * `GET /invoices/{id}`, both behind `vendorPermission:invoices.show`.
 *
 * Pure read — invoices are never vendor-initiated, and there is still no PDF
 * download endpoint on this guard. Hand-written against `ApiClient` rather
 * than `CrudApiService`, since there are only two verbs to wrap.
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
        ...rangeQueryParams('issuedAtRange', query.issuedAtRange),
      }),
    });
  }

  /**
   * One invoice, with per-line tax/discount detail and this vendor's own
   * child order. A 404 covers "does not exist", "other tenant" and "carries
   * no line of mine" alike — the backend does not distinguish them
   * (anti-enumeration).
   */
  show(id: number): Observable<InvoiceDetail | undefined> {
    return this.api.get<InvoiceDetail>(`${this.resourcePath}/${id}`);
  }
}

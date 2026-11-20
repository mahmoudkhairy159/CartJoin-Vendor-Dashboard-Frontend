import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout, VendorPayoutBalance } from '../models/payout.model';

export interface PayoutListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: PayoutStatus;
  settlementId?: number;
}

/**
 * Payouts, from `Modules/SettlementPayout/routes/vendor-api.php`.
 *
 * Pure read: no create, update or destroy route exists on this guard at all.
 */
@Injectable({ providedIn: 'root' })
export class PayoutsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'payouts';

  list(query: PayoutListQuery = {}): Observable<Paginated<Payout> | undefined> {
    return this.api.get<Paginated<Payout>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        settlementId: query.settlementId,
      }),
    });
  }

  balance(currencyId: number): Observable<VendorPayoutBalance | undefined> {
    return this.api.get<VendorPayoutBalance>('payout-balances/' + currencyId);
  }

  show(id: number): Observable<Payout | undefined> {
    return this.api.get<Payout>(`${this.resourcePath}/${id}`);
  }
}

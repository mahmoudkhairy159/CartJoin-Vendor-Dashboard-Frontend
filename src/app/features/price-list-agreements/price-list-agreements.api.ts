import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { PermissionKey } from '@core/authorization/permission-keys';
import { Paginated } from '@core/models/paginated.model';

export const PRICE_LIST_AGREEMENTS_SHOW = 'price-list-agreements.show' satisfies PermissionKey;
export const PRICE_LIST_AGREEMENTS_DECIDE = 'price-list-agreements.decide' satisfies PermissionKey;

export interface PriceListAgreement {
  id: number;
  variant_id: number;
  state: 1 | 2 | 3;
  unit_floor: string;
  funding_owner: 1 | 2;
  tenant_funding_per_unit: string;
  allow_stacking: boolean;
  terms: {
    currency_id: number;
    currency_code: string;
    company_id: number | null;
    location_id: number | null;
    user_group_id: number | null;
    channel_id: number | null;
    valid_from: string | null;
    valid_to: string | null;
    tiers: { min_quantity: number; price: string }[];
  };
}

@Injectable({ providedIn: 'root' })
export class PriceListAgreementsApi {
  private readonly api = inject(ApiClient);

  page(page: number) {
    return this.api.get<Paginated<PriceListAgreement>>('price-list-agreements', { params: { page } });
  }

  decide(id: number, decision: 'approve' | 'decline') {
    return this.api.post<PriceListAgreement>(`price-list-agreements/${id}/${decision}`, {});
  }
}

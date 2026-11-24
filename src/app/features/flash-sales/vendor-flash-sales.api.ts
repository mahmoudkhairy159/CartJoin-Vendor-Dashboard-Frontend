import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';

export interface VendorCampaign {
  id: number;
  name: string;
  starts_at: string | null;
  ends_at: string | null;
  phase: string;
  accepts_vendor_proposals: boolean;
  buyer_release_available?: boolean;
}

export interface ProposalTerms {
  variant_id: number;
  sale_price: string;
  stock_limit: number;
  per_buyer_limit: number | null;
  max_markdown_per_unit: string;
  allow_stacking: boolean;
  replaces_proposal_id?: number;
}

export interface VendorProposal extends ProposalTerms {
  id: number;
  status: number;
  status_label: string;
  reason: string | null;
}

export interface VendorCampaignReport {
  items: Array<{ variant_id: number; held_units: number; paid_units: number; cod_accepted_units: number; available_units: number | null }>;
  totals: Array<{ currency_id: number; promo_sales: string; discount_cost: string }>;
}

@Injectable({ providedIn: 'root' })
export class VendorFlashSalesApi {
  private readonly api = inject(ApiClient);

  campaigns(page: number) {
    return this.api.get<Paginated<VendorCampaign>>('flash-sales', { params: { page } });
  }

  proposals(id: number, page: number) {
    return this.api.get<Paginated<VendorProposal>>(`flash-sales/${id}/proposals`, { params: { page } });
  }

  propose(id: number, terms: ProposalTerms) {
    return this.api.post<VendorProposal>(`flash-sales/${id}/proposals`, terms);
  }

  withdraw(id: number, proposalId: number) {
    return this.api.delete<void>(`flash-sales/${id}/proposals/${proposalId}`);
  }

  report(id: number) {
    return this.api.get<VendorCampaignReport>(`flash-sales/${id}/report`);
  }
}

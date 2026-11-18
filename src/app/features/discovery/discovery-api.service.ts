import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
export interface VendorPublicationOffer {
  product_id: number;
  name: Record<string, string>;
  opted_in: number;
  status: number;
  review_notes: string | null;
  synced_at: string | null;
  sync_error: string | null;
}
export interface VendorPublicationWorkspace {
  opted_in: boolean;
  offers: VendorPublicationOffer[];
  pagination: { current_page: number; last_page: number };
}
@Injectable({ providedIn: 'root' })
export class DiscoveryApiService extends CrudApiService<VendorPublicationOffer> {
  constructor() {
    super(inject(ApiClient), 'discovery');
  }
  workspace(page = 1) {
    return this.api.get<VendorPublicationWorkspace>('discovery', { params: { page } });
  }
  consent(opted_in: boolean) {
    return this.api.put<VendorPublicationWorkspace>('discovery/consent', { opted_in });
  }
}

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { InventoryApiService } from './inventory-api.service';

/**
 * I2/I3 — the vendor balance index dropped two filters its own filter class
 * implemented (`productId`, `dateRange`) and read `perPage` where every other
 * vendor list reads `per_page`; the adjustments surface had no read route at
 * all.
 */
describe('InventoryApiService', () => {
  let http: HttpTestingController;
  let api: InventoryApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(InventoryApiService);
  });

  afterEach(() => http.verify());

  const flush = (request: TestRequest): void =>
    request.flush({ data: [], pagination: { total: 0, per_page: 15, current_page: 1 } });

  it('sends per_page, not the old camelCase spelling', () => {
    api.listBalances({ per_page: 25 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('inventory/balances'));
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('perPage')).toBe(false);
    flush(request);
  });

  it('forwards productId, which the controller now whitelists', () => {
    api.listBalances({ productId: 7 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('inventory/balances'));
    expect(request.request.params.get('productId')).toBe('7');
    flush(request);
  });

  it('forwards dateRange as a real query array, the way Laravel reads it', () => {
    api.listBalances({ dateRange: ['2026-01-01', '2026-01-31'] }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('inventory/balances'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-01-31');
    flush(request);
  });

  it('keeps the existing filters working', () => {
    api.listBalances({ search: 'wh', variantId: 3, locationId: 4, lowStock: 1 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('inventory/balances'));
    expect(request.request.params.get('search')).toBe('wh');
    expect(request.request.params.get('variantId')).toBe('3');
    expect(request.request.params.get('locationId')).toBe('4');
    expect(request.request.params.get('lowStock')).toBe('1');
    flush(request);
  });

  // I3: a vendor could post an adjustment and never see it again.
  it('reads the adjustments index', () => {
    api.listAdjustments({ search: 'damage', locationId: 2 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('inventory/adjustments'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('search')).toBe('damage');
    expect(request.request.params.get('locationId')).toBe('2');
    flush(request);
  });
});

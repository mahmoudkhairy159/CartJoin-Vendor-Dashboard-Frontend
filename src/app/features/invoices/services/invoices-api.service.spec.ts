import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { InvoiceStatus } from '@domain/enums/invoice-status';
import { apiUrl } from '../../../../testing/api-url';
import { InvoicesApiService } from './invoices-api.service';

/**
 * V1/V2 — the list's filters reached `InvoiceRepository::listForVendor` and
 * were dropped there (`->latest()` hardcoded), and there was no detail route
 * even though `findForVendor` already existed.
 */
describe('InvoicesApiService', () => {
  let http: HttpTestingController;
  let api: InvoicesApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(InvoicesApiService);
  });

  afterEach(() => http.verify());

  it('sends the status and search filters the repository now applies', () => {
    api.list({ search: 'INV-1', status: InvoiceStatus.PAID }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('invoices'));
    expect(request.request.params.get('search')).toBe('INV-1');
    expect(request.request.params.get('status')).toBe(String(InvoiceStatus.PAID));
    request.flush({ data: [], pagination: { total: 0, per_page: 15, current_page: 1 } });
  });

  it('forwards issuedAtRange as a real query array', () => {
    api.list({ issuedAtRange: ['2026-01-01', '2026-01-31'] }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('invoices'));
    expect(request.request.params.get('issuedAtRange[0]')).toBe('2026-01-01');
    expect(request.request.params.get('issuedAtRange[1]')).toBe('2026-01-31');
    request.flush({ data: [], pagination: { total: 0, per_page: 15, current_page: 1 } });
  });

  it('reads one invoice from the new detail route', () => {
    api.show(9).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('invoices/9'));
    expect(request.request.method).toBe('GET');
    request.flush({ data: { id: 9 } });
  });
});

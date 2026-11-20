import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { ServiceCaseResponseIntent } from '@domain/enums/service-case-response-intent';
import { OperationsApiService } from './operations-api.service';
import { ServicePolicy } from './operations.models';

describe('Vendor marketplace operations contract', () => {
  let api: OperationsApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OperationsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('accepts only the reviewed policy identifier and digest without choosing vendor or tenant scope', () => {
    api.accept({ id: 17, policy_hash: 'b'.repeat(64) } as ServicePolicy).subscribe();
    const request = http.expectOne(apiUrl('/marketplace-operations/policies/accept'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ policy_id: 17, policy_hash: 'b'.repeat(64) });
    request.flush({
      data: { id: 4, policy_id: 17, accepted_at: '2026-11-18T12:00:00Z' },
      success: true,
      statusCode: 200,
    });
  });
  it('sends a response revision and replay key through the vendor surface', () => {
    const command = {
      expected_revision: 9,
      idempotency_key: 'stable-response-key',
      intent: ServiceCaseResponseIntent.APPEAL,
      message: 'Please reconsider the recorded warning.',
    };
    api.respond(22, command).subscribe();
    const request = http.expectOne(apiUrl('/marketplace-operations/cases/22/responses'));
    expect(request.request.body).toEqual(command);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({ data: { id: 22 }, success: true, statusCode: 200 });
  });
  it('retains paged queue rows and their decimal currency values', () => {
    api.queue('payout-exceptions', 2, 25).subscribe((page) => {
      expect(page?.items[0]?.amount).toBe('25.50');
      expect(page?.pagination.current_page).toBe(2);
    });
    const request = http.expectOne(
      (candidate) =>
        candidate.url === apiUrl('/marketplace-operations/queues/payout-exceptions') &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('per_page') === '25',
    );
    request.flush({
      data: {
        items: [{ queue_id: 2, amount: '25.50', currency_code: 'EGP' }],
        pagination: { mode: 'offset', current_page: 2, last_page: 2, per_page: 25, total: 26, from: 26, to: 26 },
      },
      success: true,
      statusCode: 200,
    });
  });
});

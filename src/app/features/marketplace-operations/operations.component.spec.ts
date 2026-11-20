import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { ServiceCaseKind } from '@domain/enums/service-case-kind';
import { ServiceCaseStatus } from '@domain/enums/service-case-status';
import { ServiceCaseResponseIntent } from '@domain/enums/service-case-response-intent';
import { OperationsComponent } from './operations.component';
import { OperationsApiService, CurrentPolicy } from './operations-api.service';
import { ServiceCase, ServicePolicy } from './operations.models';

function serviceCase(extra: Partial<ServiceCase> = {}): ServiceCase {
  return {
    id: 1,
    kind: ServiceCaseKind.GENERAL,
    status: ServiceCaseStatus.OPEN,
    revision: 1,
    vendor_id: 2,
    vendor_name: 'Synthetic vendor',
    title: 'Synthetic concern',
    message: 'Review this synthetic concern.',
    order_id: null,
    document_id: null,
    source_reference: null,
    due_at: null,
    created_at: '2026-11-18T12:00:00Z',
    can_appeal: false,
    events: [],
    ...extra,
  };
}
function policy(id = 1): ServicePolicy {
  return {
    id,
    version: id,
    policy_hash: 'a'.repeat(64),
    dispatch_hours: 24,
    required_document_types: [],
    required_expiry_types: [],
    published_at: '2026-11-18T12:00:00Z',
    translations: {
      en: { title: 'Synthetic policy', body: 'Synthetic local rules only.' },
      ar: { title: 'سياسة تجريبية', body: 'قواعد محلية تجريبية فقط.' },
    },
  };
}
describe('Vendor service response and policy safeguards', () => {
  const page = { items: [], pagination: { current_page: 1, last_page: 1, total: 0, per_page: 15, from: null, to: null } };
  let api: {
    summary: ReturnType<typeof vi.fn>;
    cases: ReturnType<typeof vi.fn>;
    detail: ReturnType<typeof vi.fn>;
    respond: ReturnType<typeof vi.fn>;
    currentPolicy: ReturnType<typeof vi.fn>;
    accept: ReturnType<typeof vi.fn>;
    policies: ReturnType<typeof vi.fn>;
    queue: ReturnType<typeof vi.fn>;
  };
  let component: OperationsComponent;
  beforeEach(() => {
    api = {
      summary: vi.fn().mockReturnValue(of(undefined)),
      cases: vi.fn().mockReturnValue(of(page)),
      detail: vi.fn().mockReturnValue(of(serviceCase({ revision: 2 }))),
      respond: vi.fn().mockReturnValue(of(serviceCase({ revision: 2 }))),
      currentPolicy: vi.fn().mockReturnValue(of({ policy: policy(), acceptance: null })),
      accept: vi
        .fn()
        .mockReturnValue(of({ id: 7, policy_id: 1, accepted_at: '2026-11-18T13:00:00Z' })),
      policies: vi.fn().mockReturnValue(of([])),
      queue: vi.fn().mockReturnValue(of(page)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: OperationsApiService, useValue: api },
        { provide: I18nService, useValue: { language: signal('en') } },
      ],
    });
    component = TestBed.runInInjectionContext(() => new OperationsComponent());
    component.selected.set(serviceCase());
  });

  it('keeps the queue page during pagination and clears it when the queue changes', () => {
    component.loadQueue();
    const pending = new Subject<typeof page>();
    api.queue.mockReturnValue(pending);

    component.loadQueue(2, 25);
    expect(api.queue).toHaveBeenLastCalledWith('late-dispatch', 2, 25);
    expect(component.queue()).toBe(page);
    expect(component.queueLoading()).toBe(true);

    component.selectQueue('payout-exceptions');
    expect(api.queue).toHaveBeenLastCalledWith('payout-exceptions', 1, 15);
    expect(component.queue()).toBeNull();
  });
  it('does not accept a policy simply because the page was viewed', () => {
    component.loadPolicy();
    component.accept();
    expect(api.accept).not.toHaveBeenCalled();
  });
  it('accepts the exact reviewed version and reloads current acceptance evidence', () => {
    component.loadPolicy();
    component.readPolicy = true;
    component.accept();
    expect(api.accept).toHaveBeenCalledWith(policy());
    expect(api.currentPolicy).toHaveBeenCalledTimes(2);
    expect(component.readPolicy).toBe(false);
  });
  it('does not accept a stale policy while its newer version is loading', () => {
    component.currentPolicy.set({ policy: policy(), acceptance: null });
    api.currentPolicy.mockReturnValue(new Subject<CurrentPolicy>());
    component.loadPolicy();
    component.readPolicy = true;
    component.accept();
    expect(api.accept).not.toHaveBeenCalled();
  });
  it('requires an explicit reply or appeal choice', () => {
    component.message = 'An explanation for the review team.';
    component.respond();
    expect(api.respond).not.toHaveBeenCalled();
  });
  it('does not submit an appeal when no unappealed warning exists', () => {
    component.message = 'Please reconsider this synthetic warning.';
    component.intent = ServiceCaseResponseIntent.APPEAL;
    component.respond();
    expect(api.respond).not.toHaveBeenCalled();
  });
  it('allows the recorded appeal path after a case was resolved', () => {
    component.selected.set(serviceCase({ status: ServiceCaseStatus.RESOLVED, can_appeal: true }));
    component.message = 'Please review the available additional evidence.';
    component.intent = ServiceCaseResponseIntent.APPEAL;
    component.respond();
    expect(api.respond.mock.calls[0]?.[1].intent).toBe(ServiceCaseResponseIntent.APPEAL);
  });
  it('retains a stable response key across a network retry and changes it when the command changes', () => {
    api.respond.mockReturnValue(
      throwError(() => ({ statusCode: 0, message: 'Network unavailable' })),
    );
    component.message = 'A synthetic explanation from the vendor.';
    component.intent = ServiceCaseResponseIntent.REPLY;
    component.respond();
    component.respond();
    expect(api.respond.mock.calls[0]?.[1].idempotency_key).toBe(
      api.respond.mock.calls[1]?.[1].idempotency_key,
    );
    component.message = 'A changed explanation with different evidence.';
    component.respond();
    expect(api.respond.mock.calls[2]?.[1].idempotency_key).not.toBe(
      api.respond.mock.calls[0]?.[1].idempotency_key,
    );
  });
  it('preserves the explanation when refreshing a conflicted case and requires a fresh intent choice', () => {
    component.message = 'Keep this explanation while refreshing current history.';
    component.intent = ServiceCaseResponseIntent.REPLY;
    component.selectCase(1, true);
    expect(component.message).toContain('Keep this explanation');
    expect(component.selected()?.revision).toBe(2);
    expect(component.intent).toBeNull();
  });
  it('protects the draft from selecting another case or leaving the workspace', () => {
    component.message = 'This draft has not been sent yet.';
    component.selectCase(2);
    expect(api.detail).not.toHaveBeenCalled();
    expect(component.hasUnsavedChanges()).toBe(true);
    component.discardReply();
    expect(component.hasUnsavedChanges()).toBe(false);
  });
  it('does not submit duplicate replies while the first command is pending', () => {
    api.respond.mockReturnValue(new Subject<ServiceCase>());
    component.message = 'A single response for this synthetic concern.';
    component.intent = ServiceCaseResponseIntent.REPLY;
    component.respond();
    component.respond();
    expect(api.respond).toHaveBeenCalledTimes(1);
  });
  it('ignores an older case read that finishes after a newer selection', () => {
    const first = new Subject<ServiceCase>();
    const second = new Subject<ServiceCase>();
    api.detail.mockReturnValueOnce(first).mockReturnValueOnce(second);
    component.selectCase(1);
    component.selectCase(2);
    second.next(serviceCase({ id: 2 }));
    first.next(serviceCase());
    expect(component.selected()?.id).toBe(2);
  });
});

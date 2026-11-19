import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { ReviewsApiService, WorkspaceFeatureAccess } from './reviews-api.service';
import {
  VENDOR_QUESTION_ANSWER,
  VENDOR_REVIEW_REPLY,
  VendorFeatureAccessStore,
} from './vendor-feature-access.store';

const response = (tenant_id: number): WorkspaceFeatureAccess => ({
  tenant_id,
  features: [
    { key: VENDOR_REVIEW_REPLY, available: true, reason: 'included' },
    { key: VENDOR_QUESTION_ANSWER, available: false, reason: 'default_disabled' },
  ],
});

describe('Vendor feature decisions', () => {
  const activeWorkspace = signal({ tenantId: 1 });
  let requests: Subject<WorkspaceFeatureAccess>[];
  let store: VendorFeatureAccessStore;

  beforeEach(() => {
    requests = [];
    activeWorkspace.set({ tenantId: 1 });
    TestBed.configureTestingModule({
      providers: [
        { provide: WorkspaceStore, useValue: { activeWorkspace } },
        {
          provide: SessionStore,
          useValue: {
            vendorAdmin: () => ({ id: 4 }),
            credential: () => ({ sessionId: 'seller', token: 'token' }),
          },
        },
        { provide: PermissionService, useValue: { has: () => true } },
        {
          provide: ReviewsApiService,
          useValue: {
            featureAccess: () => {
              const request = new Subject<WorkspaceFeatureAccess>();
              requests.push(request);
              return request;
            },
          },
        },
      ],
    });
    store = TestBed.inject(VendorFeatureAccessStore);
    TestBed.tick();
  });

  it('uses one request for both features and discards the previous workspace decision', () => {
    requests[0]!.next(response(1));
    expect(store.decision(VENDOR_REVIEW_REPLY)).toEqual({ state: 'available' });
    expect(store.decision(VENDOR_QUESTION_ANSWER)).toEqual({
      state: 'denied',
      reason: 'default_disabled',
    });
    expect(requests).toHaveLength(1);

    activeWorkspace.set({ tenantId: 2 });
    requests[0]!.next(response(1));
    expect(store.decision(VENDOR_REVIEW_REPLY)).toEqual({ state: 'loading' });

    TestBed.tick();
    requests[1]!.next(response(2));
    expect(store.decision(VENDOR_REVIEW_REPLY)).toEqual({ state: 'available' });
  });

  it('refreshes only the matching structured denial and ignores stale refresh data', () => {
    const scope = store.scope()!;
    requests[0]!.next(response(1));
    const denied = { statusCode: 403, message: 'Forbidden' };
    expect(store.refreshAfterDenial(denied, VENDOR_REVIEW_REPLY, scope)).toBe(false);

    const featureDenial = { feature: VENDOR_REVIEW_REPLY, reason: 'not_included' };
    expect(
      store.refreshAfterDenial({ ...denied, featureDenial }, VENDOR_QUESTION_ANSWER, scope),
    ).toBe(false);
    expect(store.refreshAfterDenial({ ...denied, featureDenial }, VENDOR_REVIEW_REPLY, scope)).toBe(
      true,
    );
    requests[0]!.next(response(1));

    expect(store.decision(VENDOR_REVIEW_REPLY)).toEqual({
      state: 'denied',
      reason: 'not_included',
    });
    TestBed.tick();
    expect(requests).toHaveLength(2);
  });
});

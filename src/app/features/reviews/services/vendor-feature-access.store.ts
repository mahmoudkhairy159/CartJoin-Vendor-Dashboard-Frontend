import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { REVIEW_PERMISSIONS } from '../reviews.permissions';
import { ReviewsApiService, WorkspaceFeatureAccess } from './reviews-api.service';

export const VENDOR_REVIEW_REPLY = 'vendor.reviews.respond';
export const VENDOR_QUESTION_ANSWER = 'vendor.questions.answer';
type VendorFeature = typeof VENDOR_REVIEW_REPLY | typeof VENDOR_QUESTION_ANSWER;

const DENIAL_REASONS = [
  'not_included',
  'service_restricted',
  'marketplace_required',
  'master_disabled',
  'override_disabled',
  'default_disabled',
  'subject_unavailable',
  'permission_required',
] as const;
type DenialReason = (typeof DENIAL_REASONS)[number] | 'unavailable';

export type VendorFeatureDecision =
  { state: 'available' | 'loading' | 'error' } | { state: 'denied'; reason: DenialReason };

interface FeatureSnapshot {
  scope: string;
  features: WorkspaceFeatureAccess['features'];
  error?: true;
}

@Injectable({ providedIn: 'root' })
export class VendorFeatureAccessStore {
  private readonly api = inject(ReviewsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly workspace = inject(WorkspaceStore);
  private readonly revision = signal(0);
  private readonly snapshot = signal<FeatureSnapshot | null>(null);
  private readonly tenantId = computed(() => this.workspace.activeWorkspace()?.tenantId ?? null);

  readonly scope = computed(() => {
    const actor = this.session.vendorAdmin()?.id;
    const credential = this.session.credential();
    const tenant = this.tenantId();
    return actor && credential && tenant
      ? JSON.stringify([actor, credential.sessionId ?? credential.token, tenant])
      : null;
  });

  readonly hasReplyPermission = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, REVIEW_PERMISSIONS.respond),
  );

  constructor() {
    effect((cleanup) => {
      const scope = this.scope();
      const revision = this.revision();
      const tenantId = this.tenantId();
      if (!scope || !this.hasReplyPermission()) {
        this.snapshot.set(null);
        return;
      }

      const context = new HttpContext()
        .set(SKIP_FORBIDDEN_TOAST, true)
        .set(SKIP_GLOBAL_LOADING, true);
      const apply = (snapshot: FeatureSnapshot) => {
        if (scope === this.scope() && revision === this.revision() && this.hasReplyPermission()) {
          const previous = this.snapshot();
          this.snapshot.set(snapshot.error && previous?.scope === scope
            ? { ...snapshot, features: previous.features.filter((feature) => feature.available === false) }
            : snapshot);
        }
      };
      const request = untracked(() =>
        this.api.featureAccess({ context }).subscribe({
          next: (data) => {
            apply(
              data?.tenant_id === tenantId && Array.isArray(data.features)
                ? { scope, features: data.features }
                : { scope, features: [], error: true },
            );
          },
          error: () => apply({ scope, features: [], error: true }),
        }),
      );
      cleanup(() => request.unsubscribe());
    });

    if (this.document.defaultView) {
      fromEvent(this.document.defaultView, 'focus')
        .pipe(takeUntilDestroyed())
        .subscribe(() => this.refresh());
    }
  }

  decision(key: VendorFeature): VendorFeatureDecision {
    if (!this.hasReplyPermission()) return { state: 'denied', reason: 'permission_required' };

    const snapshot = this.snapshot();
    if (!snapshot || snapshot.scope !== this.scope()) return { state: 'loading' };

    const decision = snapshot.features.find((feature) => feature?.key === key);
    if (typeof decision?.available !== 'boolean') return { state: 'error' };

    return decision.available
      ? { state: 'available' }
      : {
          state: 'denied',
          reason: DENIAL_REASONS.find((reason) => reason === decision.reason) ?? 'unavailable',
        };
  }

  refreshAfterDenial(error: ApiError, key: VendorFeature, scope: string): boolean {
    const denial = error.featureDenial;
    if (error.statusCode !== 403 || denial?.feature !== key || scope !== this.scope()) return false;

    const snapshot = this.snapshot();
    const features = snapshot?.scope === scope ? snapshot.features : [];
    this.snapshot.set({
      scope,
      features: [
        ...features.filter((feature) => feature?.key !== key),
        { key, available: false, reason: denial.reason },
      ],
    });
    this.refresh();
    return true;
  }

  refresh(): void {
    if (this.scope() && this.hasReplyPermission()) this.revision.update((value) => value + 1);
  }
}

import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { auditTime, filter, fromEvent, merge, timer } from 'rxjs';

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
const ACCESS_REFRESH_MS = 30_000;
const ACCESS_MAX_AGE_MS = 60_000;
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
  expiresAt: number;
}

@Injectable({ providedIn: 'root' })
export class VendorFeatureAccessStore {
  private readonly api = inject(ReviewsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly workspace = inject(WorkspaceStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly revision = signal(0);
  private readonly snapshot = signal<FeatureSnapshot | null>(null);
  private expiry: ReturnType<typeof setTimeout> | undefined;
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
      if (!scope || !this.hasReplyPermission() || this.document.defaultView?.navigator.onLine === false) {
        this.setSnapshot(null);
        return;
      }

      const context = new HttpContext()
        .set(SKIP_FORBIDDEN_TOAST, true)
        .set(SKIP_GLOBAL_LOADING, true);
      const apply = (snapshot: Omit<FeatureSnapshot, 'expiresAt'>) => {
        if (scope === this.scope() && revision === this.revision() && this.hasReplyPermission()) {
          const previous = this.snapshot();
          const features = snapshot.error && previous?.scope === scope
            ? previous.features.filter((feature) => feature.available === false)
            : snapshot.features;
          this.setSnapshot({ ...snapshot, features, expiresAt: Date.now() + ACCESS_MAX_AGE_MS });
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

    const view = this.document.defaultView;
    if (view) {
      merge(fromEvent(view, 'focus'), fromEvent(view, 'online'), fromEvent(this.document, 'visibilitychange'), timer(ACCESS_REFRESH_MS, ACCESS_REFRESH_MS))
        .pipe(auditTime(100), filter(() => this.document.visibilityState === 'visible' && view.navigator.onLine), takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.refresh());
      fromEvent(view, 'offline')
        .pipe(takeUntilDestroyed())
        .subscribe(() => {
          this.setSnapshot(null);
          this.refresh();
        });
    }
    this.destroyRef.onDestroy(() => clearTimeout(this.expiry));
  }

  decision(key: VendorFeature): VendorFeatureDecision {
    if (!this.hasReplyPermission()) return { state: 'denied', reason: 'permission_required' };

    const snapshot = this.snapshot();
    if (!snapshot || snapshot.scope !== this.scope() || snapshot.expiresAt <= Date.now()) return { state: 'loading' };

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
    const current = snapshot?.scope === scope && snapshot.expiresAt > Date.now() ? snapshot : null;
    const features = current?.features ?? [];
    this.setSnapshot({
      scope,
      expiresAt: current?.expiresAt ?? Date.now() + ACCESS_MAX_AGE_MS,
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

  private setSnapshot(snapshot: FeatureSnapshot | null): void {
    clearTimeout(this.expiry);
    this.snapshot.set(snapshot);
    if (snapshot) this.expiry = setTimeout(() => this.snapshot.set(null), Math.max(0, snapshot.expiresAt - Date.now()));
  }
}

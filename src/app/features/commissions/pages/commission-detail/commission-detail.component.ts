import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  Provider,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { LocalDateTimePipe, formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { EntityReference } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import { OrderItemCommission } from '../../models/commission.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  commissionStatusLabels,
  commissionStatusVariant,
  resolutionSourceLabels,
} from '../commission-views';
import { CommissionAdjustmentListComponent } from '../commission-adjustment-list/commission-adjustment-list.component';

/**
 * One commission line, from this vendor's point of view.
 *
 * A complete server fee summary is distinct from the original recorded fee
 * and signed manual vendor balances. Missing or incomplete evidence stays
 * unknown; this page never substitutes the original as a derived net fee.
 *
 * The resource never returns `resolution_trace` (by design, to avoid leaking
 * another vendor's rule configuration) — there is nothing to show for it.
 *
 * Pure read: no action on this page writes anything — there is no dispute
 * mechanism on this guard.
 */
@Component({
  selector: 'app-commission-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MoneyPipe,
    LocalDateTimePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatCardComponent,
    StatusChipComponent,
    CommissionAdjustmentListComponent,
  ],
  providers: [
    {
      // Resolved once per route activation, from the route's own :id param —
      // scopes the embedded adjustments section without a second HTTP round
      // trip's worth of wiring. A malformed (non-numeric) :id falls back to a
      // sentinel that matches no adjustment; the page itself renders
      // not-found in that case and never mounts the embedded section.
      provide: RELATED_LIST_SCOPE,
      useFactory: (route: ActivatedRoute): Readonly<Record<string, number>> => ({
        orderItemCommissionId: numericRouteId(route.snapshot.paramMap.get('id')) ?? -1,
      }),
      deps: [ActivatedRoute],
    } satisfies Provider,
  ],
  templateUrl: './commission-detail.component.html',
  styleUrl: './commission-detail.component.scss',
})
export class CommissionDetailComponent {
  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = COMMISSION_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly commission = signal<OrderItemCommission | null>(null);
  readonly commissionId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly resolutionLabels = translatedComputed(() => resolutionSourceLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('commissions.emptyValue'));

  readonly statusVariant = commissionStatusVariant;
  readonly fixedRuleType = CommissionRuleType.FIXED;

  readonly orderReference = computed<EntityReference>(() => ({
    type: 'order',
    id: this.commission()?.order_id ?? null,
  }));

  /**
   * The order's human number, falling back to "#id" when the `order` embed is
   * absent (the resource gates it with whenLoaded).
   */
  readonly orderLabel = computed(() => {
    const record = this.commission();
    return record ? (record.order?.order_number ?? `#${record.order_id}`) : '';
  });

  /**
   * Two keys, not one: the existing `orderSubtitle` hardcodes a `#` prefix
   * that reads wrong against a real order number ("Order #ORD-7"), so a
   * resolved number uses `orderSubtitleNamed` and only the id fallback keeps
   * the `#`.
   */
  readonly orderSubtitle = translatedComputed(() => {
    const record = this.commission();
    if (!record) {
      return '';
    }

    return record.order?.order_number
      ? this.i18n.instant('commissions.detail.orderSubtitleNamed', {
          orderNumber: record.order.order_number,
        })
      : this.i18n.instant('commissions.detail.orderSubtitle', { orderId: record.order_id });
  });

  /**
   * The product that earned the commission, from the `order_items` snapshot —
   * the line used to read only "#4711". Falls back to the bare order-line id.
   */
  readonly productLabel = computed(() => {
    const record = this.commission();
    if (!record) {
      return '';
    }
    if (record.product_name) {
      return record.variant_name
        ? `${record.product_name} — ${record.variant_name}`
        : record.product_name;
    }
    return `#${record.order_item_id}`;
  });

  readonly productId = computed(() => this.commission()?.product_id ?? null);
  readonly sku = computed(() => this.commission()?.sku ?? null);

  /**
   * The currency code for `| money`, mirroring order-detail's `currencyCode()`.
   * Null when the embed is absent, in which case the figure renders without a
   * code rather than guessing one.
   */
  readonly currencyCode = computed(() => this.commission()?.currency?.code ?? null);
  readonly rateCurrencyCode = computed(() => {
    const record = this.commission();
    return record?.rate_snapshot?.currency_id === record?.currency_id ? this.currencyCode() : null;
  });

  readonly hasNetAfterAdjustments = computed(() => {
    const record = this.commission();
    return (
      record?.fee_summary_complete === true && typeof record.net_after_adjustments === 'string'
    );
  });

  readonly resolutionSourceLabel = computed(() => {
    const source = this.commission()?.resolution_source;
    return source ? (this.resolutionLabels()[source] ?? source) : this.dash();
  });

  readonly percentageDisplay = computed(() => {
    const percentage = this.commission()?.commission_percentage;
    return percentage !== null && percentage !== undefined ? `${percentage}%` : this.dash();
  });

  readonly settledAt = computed(() =>
    formatBackendUtcDateTime(
      this.commission()?.settled_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );
  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(
      this.commission()?.created_at ?? null,
      this.locale,
      'medium',
      this.dash(),
    ),
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.commissionId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.commissionId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/commissions']);
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.commission.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

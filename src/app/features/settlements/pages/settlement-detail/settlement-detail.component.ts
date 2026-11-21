import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, Subject, switchMap, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { formatBackendUtcDateRange } from '@shared/utils/date-range';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { Settlement, SettlementLine } from '../../models/settlement.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { payoutStatusLabels, payoutStatusVariant } from '../payout-views';
import {
  settlementLineColumns,
  settlementLineSourceReference,
  settlementPayoutColumns,
  settlementStatusLabels,
  settlementStatusVariant,
} from '../settlement-views';

/**
 * One settlement statement, from this vendor's point of view. Read-only:
 * no action on this page writes anything.
 *
 */
@Component({
  selector: 'app-settlement-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MoneyPipe,
    ListPageComponent,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DateRangeComponent,
    DetailPageComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-detail.component.html',
  styleUrl: './settlement-detail.component.scss',
})
export class SettlementDetailComponent {
  private readonly api = inject(SettlementsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = SETTLEMENT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly settlement = signal<Settlement | null>(null);
  readonly settlementId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => settlementStatusLabels(this.i18n));
  readonly payoutStatusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('settlements.emptyValue'));

  readonly statusVariant = settlementStatusVariant;
  readonly payoutStatusVariant = payoutStatusVariant;

  readonly linePage = signal<Paginated<SettlementLine> | null>(null);
  readonly lineStatus = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly lineRequests = new Subject<{ id: number; page: number; per_page: number }>();
  private lastLinePage = { page: 1, per_page: 10 };
  readonly payouts = computed(() => this.settlement()?.payouts ?? []);

  readonly lineColumns = translatedComputed(() => settlementLineColumns(this.i18n));
  readonly payoutColumns = translatedComputed(() => settlementPayoutColumns(this.i18n));

  readonly sourceReference = settlementLineSourceReference;

  readonly periodLabel = computed(() => {
    const record = this.settlement();
    if (!record) {
      return this.dash();
    }
    return formatBackendUtcDateRange(
      record.period_start,
      record.period_end,
      this.locale,
      this.dash(),
      this.dash(),
    );
  });

  readonly periodTitle = computed(
    () =>
      `${formatBackendUtcDateTime(this.settlement()?.period_start, this.locale, 'long', this.dash())} – ${formatBackendUtcDateTime(this.settlement()?.period_end, this.locale, 'long', this.dash())}`,
  );

  readonly closedAt = computed(() =>
    formatBackendUtcDateTime(
      this.settlement()?.closed_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );
  readonly approvedAt = computed(() =>
    formatBackendUtcDateTime(
      this.settlement()?.approved_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );
  readonly paidAt = computed(() =>
    formatBackendUtcDateTime(this.settlement()?.paid_at ?? null, this.locale, 'long', this.dash()),
  );

  /**
   * `<kind> #<id>` — the backend's own `source_type` vocabulary, translated,
   * with the source record's id. An unrecognised or absent source shows the
   * dash placeholder rather than a half-formed reference.
   */
  sourceLabel(line: SettlementLine): string {
    if (line.source_type === 'payout_return' && line.payout_id) {
      return (line.line_type_label ?? this.dash()) + ' #' + line.payout_id;
    }

    const recognized = [
      'sale',
      'commission',
      'refund',
      'commission_reversal',
      'coupon_funding',
      'coupon_funding_reversal',
      'manual_adjustment',
      'adjustment',
      'carry_forward',
    ];
    const kind =
      line.source_type && recognized.includes(line.source_type)
        ? line.source_type
        : 'recorded_entry';
    const key = `settlements.lines.sources.${kind}`;
    const translated = this.i18n.instant(key);
    const label =
      translated === key
        ? this.i18n.language() === 'ar'
          ? 'قيد مسجل'
          : 'Recorded entry'
        : translated;
    return Number.isInteger(line.source_id) && (line.source_id ?? 0) > 0
      ? `${label} #${line.source_id}`
      : label;
  }

  lineEffectiveAt(line: SettlementLine): string {
    return formatBackendUtcDateTime(line.effective_at, this.locale, 'medium', this.dash());
  }

  constructor() {
    this.lineRequests.pipe(
      switchMap(({ id, page, per_page }) => this.api.lines(id, page, per_page).pipe(
        tap((result) => {
          this.linePage.set(result ?? null);
          this.lineStatus.set(result ? 'ready' : 'error');
        }),
        catchError(() => {
          this.linePage.set(null);
          this.lineStatus.set('error');
          return of(undefined);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.settlementId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.linePage.set(null);
      this.load(id);
    });
  }

  reload(): void {
    const id = this.settlementId();
    if (id !== null) {
      this.load(id);
    }
  }

  loadLinePage(event = this.lastLinePage): void {
    const id = this.settlementId();
    if (id === null) return;
    this.lastLinePage = event;
    this.lineStatus.set('loading');
    this.lineRequests.next({ id, ...event });
  }

  backToList(): void {
    void this.router.navigate(['/settlements']);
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
          this.settlement.set(found);
          this.status.set('ready');
          this.loadLinePage({ page: 1, per_page: 10 });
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

  lineDirection(line: SettlementLine): string {
    if (line.source_type === 'carry_forward') return 'settlements.detail.carried';
    if (!/[1-9]/.test(line.amount)) return 'settlements.detail.neutral';
    return line.amount.startsWith('-') ? 'settlements.detail.debit' : 'settlements.detail.credit';
  }
}

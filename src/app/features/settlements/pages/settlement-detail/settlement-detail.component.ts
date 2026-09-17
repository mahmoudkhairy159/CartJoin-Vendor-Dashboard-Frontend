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
import { catchError, of, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { Settlement, SettlementLine } from '../../models/settlement.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import {
  payoutStatusLabels,
  payoutStatusVariant,
} from '../payout-views';
import { settlementStatusLabels, settlementStatusVariant } from '../settlement-views';

/**
 * One settlement statement, from this vendor's point of view. Read-only:
 * no action on this page writes anything.
 *
 * `lines`/`payouts` are only populated once the backend's `SettlementResource`
 * fix has landed (it eager-loads both but historically never serialized
 * them) — this page builds against the now-real shape.
 */
@Component({
  selector: 'app-settlement-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MoneyPipe,
    ActionButtonComponent,
    DetailHeaderComponent,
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

  readonly lines = computed(() => this.settlement()?.lines ?? []);
  readonly payouts = computed(() => this.settlement()?.payouts ?? []);

  readonly periodLabel = computed(() => {
    const record = this.settlement();
    if (!record) {
      return this.dash();
    }
    return `${formatBackendUtcDateTime(record.period_start, this.locale, 'medium', this.dash())} – ${formatBackendUtcDateTime(record.period_end, this.locale, 'medium', this.dash())}`;
  });

  readonly closedAt = computed(() =>
    formatBackendUtcDateTime(this.settlement()?.closed_at ?? null, this.locale, 'long', this.dash()),
  );
  readonly approvedAt = computed(() =>
    formatBackendUtcDateTime(this.settlement()?.approved_at ?? null, this.locale, 'long', this.dash()),
  );
  readonly paidAt = computed(() =>
    formatBackendUtcDateTime(this.settlement()?.paid_at ?? null, this.locale, 'long', this.dash()),
  );

  lineEffectiveAt(line: SettlementLine): string {
    return formatBackendUtcDateTime(line.effective_at, this.locale, 'medium', this.dash());
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.settlementId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.settlementId();
    if (id !== null) {
      this.load(id);
    }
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
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

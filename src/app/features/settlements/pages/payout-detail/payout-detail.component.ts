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

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { PayoutStatus } from '@domain/enums/payout-status';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { EntityReference } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PAYOUT_PERMISSIONS } from '../../settlements.permissions';
import { Payout, VendorPayoutBalance } from '../../models/payout.model';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { payoutStatusLabels, payoutStatusVariant } from '../payout-views';

/** One entry of the rendered `destination_snapshot` key-value list. */
export interface DestinationSnapshotEntry {
  key: string;
  value: string;
}

/**
 * One payout, from this vendor's point of view. Read-only: no action on this
 * page writes anything, and no route on this guard can move a payout's
 * status.
 *
 * `destination_snapshot` is pre-masked by the backend
 * (`{provider, holder: '****', reference: masked}`) — rendered as a plain
 * read-only key-value list (or plain text, if the backend ever sends a bare
 * string), never as raw JSON, and with no edit affordance.
 */
@Component({
  selector: 'app-payout-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MoneyPipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-detail.component.html',
  styleUrl: './payout-detail.component.scss',
})
export class PayoutDetailComponent {
  private readonly api = inject(PayoutsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = PAYOUT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly payout = signal<Payout | null>(null);
  readonly balance = signal<VendorPayoutBalance | null>(null);
  readonly balanceFields = ['pending_payouts', 'held_payouts', 'available_to_payout', 'paid_payouts'] as const;
  readonly availableAt = computed(() =>
    formatBackendUtcDateTime(this.payout()?.available_at, this.locale, 'medium', this.dash()),
  );
  readonly payoutId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('settlements.emptyValue'));

  readonly statusVariant = payoutStatusVariant;
  protected readonly unknownOutcomeStatus = PayoutStatus.OUTCOME_UNKNOWN;

  readonly settlementReference = computed<EntityReference>(() => ({
    type: 'settlement',
    id: this.payout()?.settlement_id ?? null,
  }));

  /**
   * Readable settlement reference for the fact's link text — the settlement
   * number when the embed resolved, otherwise the bare `#id`.
   */
  readonly settlementLabel = computed(() => {
    const record = this.payout();
    if (!record) {
      return '';
    }
    return record.settlement?.settlement_number ?? `#${record.settlement_id}`;
  });

  /**
   * Two keys, mirroring commission-detail's order subtitle: the settlement
   * number reads without a `#`, so the named embed uses the plain-named key
   * and only the id fallback keeps the `#`.
   */
  readonly settlementSubtitle = translatedComputed(() => {
    const record = this.payout();
    if (!record) {
      return '';
    }
    return record.settlement?.settlement_number
      ? this.i18n.instant('settlements.payouts.detail.settlementSubtitleNamed', {
          settlementNumber: record.settlement.settlement_number,
        })
      : this.i18n.instant('settlements.payouts.detail.settlementSubtitle', {
          id: record.settlement_id,
        });
  });

  readonly transferredAt = computed(() =>
    formatBackendUtcDateTime(
      this.payout()?.transferred_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );
  readonly paidAt = computed(() =>
    formatBackendUtcDateTime(this.payout()?.paid_at ?? null, this.locale, 'long', this.dash()),
  );

  /** `destination_snapshot` as a string, when the backend sends bare text. */
  readonly destinationSnapshotText = computed<string | null>(() => {
    const snapshot = this.payout()?.destination_snapshot;
    return typeof snapshot === 'string' ? snapshot : null;
  });

  /** `destination_snapshot` as a flat key-value list, when it's an object. */
  readonly destinationSnapshotEntries = computed<readonly DestinationSnapshotEntry[]>(() => {
    const snapshot = this.payout()?.destination_snapshot;
    if (snapshot === null || snapshot === undefined || typeof snapshot === 'string') {
      return [];
    }

    return Object.entries(snapshot).map(([key, value]) => ({
      key,
      value: value === null || value === undefined ? this.dash() : String(value),
    }));
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.payoutId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.payoutId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/payouts']);
  }

  private load(id: number): void {
    this.status.set('loading');
    this.balance.set(null);

    this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.payout.set(found);
          this.api.balance(found.currency_id).pipe(
            catchError(() => of(undefined)),
            takeUntilDestroyed(this.destroyRef),
          ).subscribe((balance) => {
            if (this.payoutId() === id) this.balance.set(balance ?? null);
          });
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

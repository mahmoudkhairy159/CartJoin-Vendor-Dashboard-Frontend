import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent, DataTablePageEvent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent, StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ListStatus } from '@shared/utils/list-page';
import { statusTone } from '@shared/utils/status-tone';
import { PRICE_LIST_AGREEMENTS_DECIDE, PriceListAgreement, PriceListAgreementsApi } from './price-list-agreements.api';

/** The page size is server-fixed; the paginator only pages, it never resizes. */
const NO_PAGE_SIZE_OPTIONS: readonly number[] = [];

@Component({
  selector: 'app-price-list-agreements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    ListPageComponent,
    LocalDateTimePipe,
    MoneyPipe,
    StatusChipComponent,
  ],
  templateUrl: './price-list-agreements.component.html',
  styleUrl: './price-list-agreements.component.scss',
})
export class PriceListAgreementsComponent {
  private readonly api = inject(PriceListAgreementsApi);
  private readonly workspace = inject(WorkspaceStore);
  private readonly destroy = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  readonly permission = PRICE_LIST_AGREEMENTS_DECIDE;
  readonly page = signal<Paginated<PriceListAgreement> | null>(null);
  readonly pending = signal(false);
  readonly message = signal<string | null>(null);

  readonly pageSizeOptions = NO_PAGE_SIZE_OPTIONS;

  /** First-load state for `app-list-page`; a failed decide keeps the table and shows an alert. */
  readonly status = computed<ListStatus>(() => {
    if (this.pending()) return 'loading';
    if (this.message() && !this.page()) return 'error';
    return 'ready';
  });

  readonly columns = translatedComputed((): readonly DataTableColumn<PriceListAgreement>[] => [
    { key: 'variant_id', header: this.i18n.instant('priceListAgreements.variant') },
    { key: 'state', header: this.i18n.instant('priceListAgreements.columns.status') },
    { key: 'unit_floor', header: this.i18n.instant('priceListAgreements.floor'), align: 'end' },
    { key: 'funding_owner', header: this.i18n.instant('priceListAgreements.funding') },
    { key: 'allow_stacking', header: this.i18n.instant('priceListAgreements.stacking') },
    { key: 'scope', header: this.i18n.instant('priceListAgreements.columns.scope') },
    { key: 'validity', header: this.i18n.instant('priceListAgreements.columns.validity') },
    { key: 'tiers', header: this.i18n.instant('priceListAgreements.columns.tiers') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions') },
  ]);

  /** Pending → warning, approved → success, declined → danger. */
  readonly stateVariant = (state: PriceListAgreement['state']): StatusChipVariant =>
    statusTone(state, { pending: [1], positive: [2], negative: [3] });

  constructor() {
    effect(() => {
      const tenant = this.workspace.activeTenantId();
      this.page.set(null);
      this.pending.set(false);
      this.message.set(null);
      if (tenant) untracked(() => this.load(1));
    });
  }

  onPage(event: DataTablePageEvent): void {
    this.load(event.page);
  }

  load(page: number): void {
    const tenant = this.workspace.activeTenantId();
    if (!tenant) return;
    this.pending.set(true);
    this.api.page(page).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (tenant === this.workspace.activeTenantId()) this.pending.set(false); }),
    ).subscribe({
      next: (data) => { if (tenant === this.workspace.activeTenantId()) this.page.set(data ?? null); },
      error: (error) => { if (tenant === this.workspace.activeTenantId()) this.message.set(error.message || 'errors.generic'); },
    });
  }

  decide(row: PriceListAgreement, decision: 'approve' | 'decline'): void {
    const tenant = this.workspace.activeTenantId();
    if (!tenant || this.pending() || row.state !== 1) return;
    this.pending.set(true);
    this.message.set(null);
    this.api.decide(row.id, decision).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (tenant === this.workspace.activeTenantId()) this.pending.set(false); }),
    ).subscribe({
      next: (updated) => {
        if (!updated || tenant !== this.workspace.activeTenantId()) return;
        this.page.update((page) => page && ({ ...page, items: page.items.map((item) => item.id === updated.id ? updated : item) }));
      },
      error: (error) => { if (tenant === this.workspace.activeTenantId()) this.message.set(error.message || 'errors.generic'); },
    });
  }
}

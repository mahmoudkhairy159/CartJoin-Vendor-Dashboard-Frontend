import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { auditTime, filter, finalize, fromEvent, merge, timeout, timer } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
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
import { VendorCampaign, VendorCampaignReport, VendorFlashSalesApi, VendorProposal } from './vendor-flash-sales.api';

import { VENDOR_FLASH_SALES_PROPOSE, VENDOR_FLASH_SALES_SHOW } from './vendor-flash-sales.permissions';

type ReportItem = VendorCampaignReport['items'][number];
type ReportTotal = VendorCampaignReport['totals'][number];
type ProposalField = 'variant_id' | 'sale_price' | 'stock_limit' | 'per_buyer_limit' | 'max_markdown_per_unit';

/** Page size is server-fixed; the paginator only pages, it never resizes. */
const NO_PAGE_SIZE_OPTIONS: readonly number[] = [];
const MONEY_FIELDS: ReadonlySet<ProposalField> = new Set<ProposalField>(['sale_price', 'max_markdown_per_unit']);
const SAVED_MESSAGE = 'vendorFlash.saved';

@Component({
  selector: 'app-vendor-flash-sales',
  imports: [
    HasPermissionDirective,
    ReactiveFormsModule,
    TranslatePipe,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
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
  templateUrl: './vendor-flash-sales.component.html',
  styleUrl: './vendor-flash-sales.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorFlashSalesComponent {
  private readonly api = inject(VendorFlashSalesApi);
  private readonly workspace = inject(WorkspaceStore);
  private readonly session = inject(SessionStore);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly document = inject(DOCUMENT);
  private buyerRefreshScope: string | null = null;
  private readonly scope = computed(() => {
    const tenant = this.workspace.activeTenantId();
    const actor = this.session.vendorAdmin()?.id;
    return tenant && actor ? `${tenant}:${actor}` : null;
  });
  readonly proposePermission = VENDOR_FLASH_SALES_PROPOSE;
  readonly reportPermission = VENDOR_FLASH_SALES_SHOW;
  readonly campaigns = signal<Paginated<VendorCampaign> | null>(null);
  readonly selected = signal<VendorCampaign | null>(null);
  readonly proposals = signal<Paginated<VendorProposal> | null>(null);
  readonly report = signal<VendorCampaignReport | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly replacement = signal<number | null>(null);
  readonly form = this.fb.group({
    variant_id: [0, [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
    sale_price: ['', [Validators.required, Validators.pattern(/^\d{1,8}(?:\.\d{1,2})?$/)]],
    stock_limit: [0, [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
    per_buyer_limit: this.fb.control<number | null>(null, Validators.pattern(/^[1-9]\d*$/)),
    max_markdown_per_unit: ['', [Validators.required, Validators.pattern(/^\d{1,8}(?:\.\d{1,2})?$/)]],
    allow_stacking: false,
  });

  private readonly i18n = inject(I18nService);
  readonly pageSizeOptions = NO_PAGE_SIZE_OPTIONS;

  /** `message` carries both the success confirmation and error keys; split them for presentation. */
  readonly successMessage = computed(() => (this.message() === SAVED_MESSAGE ? SAVED_MESSAGE : null));
  readonly errorMessage = computed(() => {
    const message = this.message();
    return message && message !== SAVED_MESSAGE ? message : null;
  });

  readonly campaignsStatus = computed<ListStatus>(() => {
    if (this.loading()) return 'loading';
    if (this.errorMessage() && !this.campaigns()) return 'error';
    return 'ready';
  });
  readonly proposalsStatus = computed<ListStatus>(() => (this.busy() && !this.proposals() ? 'loading' : 'ready'));

  readonly campaignColumns = translatedComputed((): readonly DataTableColumn<VendorCampaign>[] => [
    { key: 'name', header: this.i18n.instant('vendorFlash.columns.campaign') },
    { key: 'phase', header: this.i18n.instant('vendorFlash.columns.phase') },
    { key: 'starts_at', header: this.i18n.instant('vendorFlash.columns.startsAt') },
    { key: 'ends_at', header: this.i18n.instant('vendorFlash.columns.endsAt') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions') },
  ]);

  readonly proposalColumns = translatedComputed((): readonly DataTableColumn<VendorProposal>[] => [
    { key: 'variant_id', header: this.i18n.instant('vendorFlash.variant') },
    { key: 'status', header: this.i18n.instant('vendorFlash.columns.status') },
    { key: 'sale_price', header: this.i18n.instant('vendorFlash.price'), align: 'end' },
    { key: 'stock_limit', header: this.i18n.instant('vendorFlash.stock'), align: 'end' },
    { key: 'max_markdown_per_unit', header: this.i18n.instant('vendorFlash.markdown'), align: 'end' },
    { key: 'reason', header: this.i18n.instant('vendorFlash.columns.reason'), cell: (row) => row.reason ?? '—' },
    { key: 'actions', header: this.i18n.instant('table.columns.actions') },
  ]);

  readonly reportItemColumns = translatedComputed((): readonly DataTableColumn<ReportItem>[] => [
    { key: 'variant_id', header: this.i18n.instant('vendorFlash.reportColumns.variant') },
    { key: 'held_units', header: this.i18n.instant('vendorFlash.reportColumns.held'), align: 'end' },
    { key: 'paid_units', header: this.i18n.instant('vendorFlash.reportColumns.paid'), align: 'end' },
    { key: 'cod_accepted_units', header: this.i18n.instant('vendorFlash.reportColumns.cod'), align: 'end' },
    { key: 'available_units', header: this.i18n.instant('vendorFlash.reportColumns.available'), align: 'end', cell: (row) => row.available_units ?? '—' },
  ]);

  readonly reportTotalColumns = translatedComputed((): readonly DataTableColumn<ReportTotal>[] => [
    { key: 'currency_id', header: this.i18n.instant('vendorFlash.reportColumns.currency') },
    { key: 'promo_sales', header: this.i18n.instant('vendorFlash.reportColumns.sales'), align: 'end' },
    { key: 'discount_cost', header: this.i18n.instant('vendorFlash.reportColumns.cost'), align: 'end' },
  ]);

  /** Campaign phase to chip tone; unknown phases stay neutral. */
  readonly phaseVariant = (phase: string): StatusChipVariant =>
    phase === 'scheduled'
      ? 'info'
      : statusTone(phase, { positive: ['active'], inactive: ['ended', 'cancelled', 'archived'] });

  /** FlashSaleProposalStatus: 1 pending, 2 approved, 3 rejected, 4 withdrawn, 5 superseded. */
  readonly proposalVariant = (status: number): StatusChipVariant =>
    statusTone(status, { pending: [1], positive: [2], negative: [3], inactive: [4, 5] });

  /** Translation key of the first failing validator, once the field was touched. */
  readonly fieldError = (field: ProposalField): string | null => {
    const control = this.form.controls[field];
    if (!control.touched || !control.errors) return null;
    if (control.errors['required']) return 'validation.required';
    return MONEY_FIELDS.has(field) ? 'validation.moneyFormat' : 'validation.pattern';
  };

  onCampaignPage(event: DataTablePageEvent): void {
    this.loadCampaigns(event.page);
  }

  onProposalPage(event: DataTablePageEvent): void {
    this.loadProposals(event.page);
  }

  constructor() {
    effect(() => {
      const scope = this.scope();
      this.campaigns.set(null);
      this.selected.set(null);
      this.proposals.set(null);
      this.report.set(null);
      this.busy.set(false);
      this.loading.set(false);
      this.message.set(null);
      this.resetForm();
      if (scope) untracked(() => this.loadCampaigns(1));
    });
    const view = this.document.defaultView;
    if (view) {
      merge(fromEvent(view, 'focus'), fromEvent(view, 'online'), fromEvent(this.document, 'visibilitychange'), timer(30_000, 30_000))
        .pipe(auditTime(100), filter(() => this.document.visibilityState === 'visible' && view.navigator.onLine), takeUntilDestroyed(this.destroy))
        .subscribe(() => {
          const page = this.campaigns()?.pagination.current_page;
          if (page && this.selected()) this.loadCampaigns(page, true);
        });
      fromEvent(view, 'offline').pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.clearBuyerReadiness());
    }
  }

  loadCampaigns(page: number, background = false): void {
    const scope = this.scope();
    if (!scope || this.loading()) return;
    if (background) {
      if (this.buyerRefreshScope === scope) return;
      this.buyerRefreshScope = scope;
      this.api.campaigns(page).pipe(timeout(10_000), takeUntilDestroyed(this.destroy), finalize(() => {
        if (this.buyerRefreshScope === scope) this.buyerRefreshScope = null;
      })).subscribe({
        next: (data) => {
          if (scope !== this.scope() || this.loading() || page !== this.campaigns()?.pagination.current_page
            || this.document.defaultView?.navigator.onLine === false) return;
          const updated = data?.items.find((row) => row.id === this.selected()?.id);
          if (updated) this.selected.set(updated);
          else this.clearBuyerReadiness();
        },
        error: () => { if (scope === this.scope()) this.clearBuyerReadiness(); },
      });
      return;
    }
    this.loading.set(true);
    this.api.campaigns(page).pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      if (scope === this.scope()) this.loading.set(false);
    })).subscribe({
      next: (data) => { if (scope === this.scope()) this.campaigns.set(data ?? null); },
      error: (error) => { if (scope === this.scope()) this.message.set(error.message || 'errors.generic'); },
    });
  }

  private clearBuyerReadiness(): void {
    this.selected.update((row) => row && { ...row, buyer_release_available: undefined });
  }

  select(campaign: VendorCampaign): void {
    this.selected.set(campaign);
    this.proposals.set(null);
    this.report.set(null);
    this.message.set(null);
    this.resetForm();
    this.loadProposals(1);
  }

  loadProposals(page: number): void {
    const campaign = this.selected();
    const scope = this.scope();
    if (!campaign || !scope) return;
    this.busy.set(true);
    this.api.proposals(campaign.id, page).pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      if (scope === this.scope()) this.busy.set(false);
    })).subscribe({
      next: (data) => { if (scope === this.scope() && campaign.id === this.selected()?.id) this.proposals.set(data ?? null); },
      error: (error) => { if (scope === this.scope()) this.message.set(error.message || 'errors.generic'); },
    });
  }

  revise(proposal: VendorProposal): void {
    this.replacement.set(proposal.id);
    this.form.patchValue(proposal);
  }

  resetForm(): void {
    this.replacement.set(null);
    this.form.reset();
  }

  submit(campaign: VendorCampaign): void {
    if (this.form.invalid || this.busy() || !campaign.accepts_vendor_proposals) return;
    const replacement = this.replacement();
    const scope = this.scope();
    this.busy.set(true);
    this.message.set(null);
    this.api.propose(campaign.id, {
      ...this.form.getRawValue(),
      ...(replacement === null ? {} : { replaces_proposal_id: replacement }),
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        if (scope !== this.scope()) return;
        this.resetForm();
        this.message.set('vendorFlash.saved');
        this.loadProposals(1);
      },
      error: (error) => {
        if (scope !== this.scope()) return;
        this.busy.set(false);
        this.message.set(error.message || 'errors.generic');
      },
    });
  }

  withdraw(campaign: VendorCampaign, proposal: VendorProposal): void {
    if (this.busy() || (proposal.status !== 1 && proposal.status !== 2)) return;
    const scope = this.scope();
    this.busy.set(true);
    this.api.withdraw(campaign.id, proposal.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { if (scope === this.scope()) this.loadProposals(this.proposals()?.pagination.current_page ?? 1); },
      error: (error) => {
        if (scope !== this.scope()) return;
        this.busy.set(false);
        this.message.set(error.message || 'errors.generic');
      },
    });
  }

  loadReport(campaign: VendorCampaign): void {
    const scope = this.scope();
    this.busy.set(true);
    this.api.report(campaign.id).pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      if (scope === this.scope()) this.busy.set(false);
    })).subscribe({
      next: (data) => { if (scope === this.scope() && campaign.id === this.selected()?.id) this.report.set(data ?? null); },
      error: (error) => { if (scope === this.scope()) this.message.set(error.message || 'errors.generic'); },
    });
  }
}

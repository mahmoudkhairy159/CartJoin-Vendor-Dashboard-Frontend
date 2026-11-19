import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { Paginated } from '@core/models/paginated.model';
import { VendorCampaign, VendorCampaignReport, VendorFlashSalesApi, VendorProposal } from './vendor-flash-sales.api';

import { VENDOR_FLASH_SALES_PROPOSE, VENDOR_FLASH_SALES_SHOW } from './vendor-flash-sales.permissions';

@Component({
  selector: 'app-vendor-flash-sales',
  imports: [DatePipe, HasPermissionDirective, ReactiveFormsModule, TranslatePipe],
  template: `
    <h1>{{ 'nav.flashSales' | translate }}</h1>
    <div class="card p-20 mb-20">
      @if (loading()) { <p role="status">{{ 'vendorFlash.loading' | translate }}</p> }
      @for (campaign of campaigns()?.items; track campaign.id) {
        <div class="mb-15">
          <button class="btn" type="button" [disabled]="busy()" (click)="select(campaign)">{{ campaign.name }}</button>
          <span>{{ ('vendorFlash.phases.' + campaign.phase) | translate }} · {{ campaign.starts_at | date: 'medium' }} – {{ campaign.ends_at | date: 'medium' }}</span>
        </div>
      } @empty {
        @if (!loading() && !message()) { <p>{{ 'vendorFlash.empty' | translate }}</p> }
      }
      @if (campaigns()?.pagination; as pagination) {
        @if (pagination.current_page > 1) {
          <button class="btn" type="button" (click)="loadCampaigns(pagination.current_page - 1)">{{ 'vendorFlash.previous' | translate }}</button>
        }
        @if (pagination.current_page < pagination.last_page) {
          <button class="btn" type="button" (click)="loadCampaigns(pagination.current_page + 1)">{{ 'vendorFlash.next' | translate }}</button>
        }
      }
    </div>
    @if (selected(); as campaign) {
      <section class="card p-20 mb-20">
        <h2>{{ campaign.name }}</h2>
        @for (row of proposals()?.items; track row.id) {
          <div class="mb-15">
            <strong>#{{ row.variant_id }} · {{ row.status_label }}</strong>
            <p>{{ 'vendorFlash.terms' | translate: { price: row.sale_price, stock: row.stock_limit, markdown: row.max_markdown_per_unit } }}</p>
            @if (row.reason) { <p>{{ row.reason }}</p> }
            <ng-container *appHasPermission="proposePermission">
              @if (row.status === 1 || row.status === 2) {
                <button class="btn" type="button" [disabled]="busy()" (click)="withdraw(campaign, row)">{{ 'vendorFlash.withdraw' | translate }}</button>
              }
              @if (campaign.accepts_vendor_proposals && (row.status === 1 || row.status === 2)) {
                <button class="btn" type="button" [disabled]="busy()" (click)="revise(row)">{{ 'vendorFlash.revise' | translate }}</button>
              }
            </ng-container>
          </div>
        }
        @if (proposals()?.pagination; as pagination) {
          @if (pagination.current_page > 1) {
            <button class="btn" type="button" [disabled]="busy()" (click)="loadProposals(pagination.current_page - 1)">{{ 'vendorFlash.previous' | translate }}</button>
          }
          @if (pagination.current_page < pagination.last_page) {
            <button class="btn" type="button" [disabled]="busy()" (click)="loadProposals(pagination.current_page + 1)">{{ 'vendorFlash.next' | translate }}</button>
          }
        }
        @if (campaign.accepts_vendor_proposals) {
          <form *appHasPermission="proposePermission" [formGroup]="form" (ngSubmit)="submit(campaign)">
            <h3>{{ (replacement() ? 'vendorFlash.revise' : 'vendorFlash.propose') | translate }}</h3>
            <p>{{ 'vendorFlash.funding' | translate }}</p>
            <div class="row">
              <label class="col-md-4 mb-15">{{ 'vendorFlash.variant' | translate }}<input class="input-control" type="number" formControlName="variant_id" min="1" required /></label>
              <label class="col-md-4 mb-15">{{ 'vendorFlash.price' | translate }}<input class="input-control" inputmode="decimal" formControlName="sale_price" required /></label>
              <label class="col-md-4 mb-15">{{ 'vendorFlash.stock' | translate }}<input class="input-control" type="number" formControlName="stock_limit" min="1" required /></label>
              <label class="col-md-4 mb-15">{{ 'vendorFlash.buyerLimit' | translate }}<input class="input-control" type="number" formControlName="per_buyer_limit" min="1" /></label>
              <label class="col-md-4 mb-15">{{ 'vendorFlash.markdown' | translate }}<input class="input-control" inputmode="decimal" formControlName="max_markdown_per_unit" required /></label>
              <label class="col-md-4 mb-15"><input type="checkbox" formControlName="allow_stacking" /> {{ 'vendorFlash.stacking' | translate }}</label>
            </div>
            <button class="btn btn-primary" type="submit" [disabled]="form.invalid || busy()">{{ 'vendorFlash.submit' | translate }}</button>
            @if (replacement()) { <button class="btn" type="button" (click)="resetForm()">{{ 'vendorFlash.clear' | translate }}</button> }
          </form>
        }
      </section>
      <section class="card p-20" *appHasPermission="reportPermission">
        <button class="btn" type="button" [disabled]="busy()" (click)="loadReport(campaign)">{{ 'vendorFlash.report' | translate }}</button>
        @if (report(); as data) {
          @for (item of data.items; track item.variant_id) {
            <p>{{ 'vendorFlash.reportRow' | translate: { variant: item.variant_id, held: item.held_units, paid: item.paid_units, cod: item.cod_accepted_units, available: item.available_units ?? '—' } }}</p>
          }
          @for (total of data.totals; track total.currency_id) {
            <p>{{ 'vendorFlash.reportTotal' | translate: { currency: total.currency_id, sales: total.promo_sales, cost: total.discount_cost } }}</p>
          }
        }
      </section>
    }
    @if (message(); as messageKey) { <p role="status">{{ messageKey | translate }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorFlashSalesComponent {
  private readonly api = inject(VendorFlashSalesApi);
  private readonly workspace = inject(WorkspaceStore);
  private readonly session = inject(SessionStore);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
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
  }

  loadCampaigns(page: number): void {
    const scope = this.scope();
    if (!scope || this.loading()) return;
    this.loading.set(true);
    this.api.campaigns(page).pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      if (scope === this.scope()) this.loading.set(false);
    })).subscribe({
      next: (data) => { if (scope === this.scope()) this.campaigns.set(data ?? null); },
      error: (error) => { if (scope === this.scope()) this.message.set(error.message || 'errors.generic'); },
    });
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

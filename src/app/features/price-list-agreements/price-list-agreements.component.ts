import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { Paginated } from '@core/models/paginated.model';
import { PRICE_LIST_AGREEMENTS_DECIDE, PriceListAgreement, PriceListAgreementsApi } from './price-list-agreements.api';

@Component({
  selector: 'app-price-list-agreements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, HasPermissionDirective],
  templateUrl: './price-list-agreements.component.html',
})
export class PriceListAgreementsComponent {
  private readonly api = inject(PriceListAgreementsApi);
  private readonly workspace = inject(WorkspaceStore);
  private readonly destroy = inject(DestroyRef);
  readonly permission = PRICE_LIST_AGREEMENTS_DECIDE;
  readonly page = signal<Paginated<PriceListAgreement> | null>(null);
  readonly pending = signal(false);
  readonly message = signal<string | null>(null);

  constructor() {
    effect(() => {
      const tenant = this.workspace.activeTenantId();
      this.page.set(null);
      this.pending.set(false);
      this.message.set(null);
      if (tenant) untracked(() => this.load(1));
    });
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

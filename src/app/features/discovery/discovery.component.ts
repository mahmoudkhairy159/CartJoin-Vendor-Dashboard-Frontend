import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { I18nService } from '@core/i18n/i18n.service';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { DiscoveryApiService, VendorPublicationWorkspace } from './discovery-api.service';
@Component({
  selector: 'app-discovery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatCheckboxModule,
    LoadingBlockComponent,
    PaginatorComponent,
  ],
  templateUrl: './discovery.component.html',
  styleUrl: './discovery.component.scss',
})
export class DiscoveryComponent {
  private readonly api = inject(DiscoveryApiService);
  private readonly destroy = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly workspace = signal<VendorPublicationWorkspace | null>(null);
  readonly offersPage = computed(() => {
    const workspace = this.workspace();
    return workspace ? { items: workspace.offers, pagination: workspace.pagination } : null;
  });
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly saved = signal(false);
  optedIn = false;
  private readonly stores = inject(WorkspaceStore);
  private generation = 0;
  constructor() {
    effect(() => {
      const id = this.stores.activeTenantId();
      untracked(() => {
        this.generation++;
        this.workspace.set(null);
        this.optedIn = false;
        this.loading.set(false);
        this.error.set(false);
        this.busy.set(false);
        this.saved.set(false);
        if (id) this.load();
      });
    });
  }
  t(en: string, ar: string) {
    return this.i18n.language() === 'ar' ? ar : en;
  }
  name(value: Record<string, string>) {
    return value[this.i18n.language()] ?? value['en'] ?? value['ar'] ?? this.t('Product', 'منتج');
  }
  status(value: number) {
    return value === 1
      ? this.t('Awaiting platform review', 'بانتظار مراجعة المنصة')
      : value === 2
        ? this.t('Approved; eligibility checked separately', 'معتمد؛ تُفحص الأهلية بصورة مستقلة')
        : this.t('Rejected', 'مرفوض');
  }
  load(page = this.workspace()?.pagination.current_page, perPage = this.workspace()?.pagination.per_page) {
    if (this.loading() || this.busy() || !this.stores.activeTenantId()) return;
    const generation = this.generation;
    this.loading.set(true);
    this.error.set(false);
    this.api
      .workspace(page, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (generation !== this.generation) return;
          this.workspace.set(r ?? null);
          this.optedIn = !!r?.opted_in;
          this.loading.set(false);
        },
        error: () => {
          if (generation !== this.generation) return;
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
  save() {
    if (this.busy() || this.loading() || !this.stores.activeTenantId()) return;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set(false);
    this.saved.set(false);
    this.api
      .consent(this.optedIn)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (generation !== this.generation) return;
          this.workspace.set(r ?? null);
          this.busy.set(false);
          this.saved.set(true);
        },
        error: () => {
          if (generation !== this.generation) return;
          this.busy.set(false);
          this.error.set(true);
        },
      });
  }
}

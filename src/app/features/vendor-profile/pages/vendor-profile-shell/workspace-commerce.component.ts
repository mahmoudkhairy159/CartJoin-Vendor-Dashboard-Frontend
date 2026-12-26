import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { WorkspaceCommerce } from '../../models/workspace-commerce.model';
import { VendorProfileApiService } from '../../services/vendor-profile-api.service';

interface CommerceQuery {
  tenantId: number | null;
  page: number;
}

@Component({
  selector: 'app-workspace-commerce',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    DetailSectionComponent,
    LoadingBlockComponent,
    MoneyPipe,
    TranslatePipe,
  ],
  templateUrl: './workspace-commerce.component.html',
  styleUrl: './workspace-commerce.component.scss',
})
export class WorkspaceCommerceComponent {
  private readonly api = inject(VendorProfileApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly workspace = inject(WorkspaceStore).activeWorkspace;
  private readonly opened = signal(false);
  // A different workspace starts at page one, including when switching back.
  readonly query = linkedSignal<CommerceQuery>(() => ({
    tenantId: this.workspace()?.tenantId ?? null,
    page: 1,
  }));
  private readonly response = signal<{
    query: CommerceQuery;
    data?: WorkspaceCommerce;
    error?: string;
  } | null>(null);
  // Hide the previous result synchronously, even before effect cleanup runs.
  readonly current = computed(() => {
    const result = this.response();
    return result?.query === this.query() ? result : null;
  });
  readonly loading = computed(() => this.opened() && !this.current());

  constructor() {
    effect((onCleanup) => {
      const query = this.query();
      if (query.tenantId === null || !this.opened()) return;
      const request = untracked(() =>
        this.api
          .commerce(query.page)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (data) => {
              if (query !== this.query()) return;
              this.response.set(data ? { query, data } : { query, error: 'errors.generic' });
            },
            error: (error: ApiError) => {
              if (query === this.query()) this.response.set({ query, error: apiErrorMessage(error) });
            },
          }),
      );
      onCleanup(() => request.unsubscribe());
    });
  }

  load(page = this.query().page): void {
    const tenantId = this.workspace()?.tenantId;
    const last = this.current()?.data?.placements.last_page ?? this.query().page;
    if (!tenantId || page < 1 || (page > last && page >= this.query().page)) return;
    this.query.set({ tenantId, page });
    this.opened.set(true);
  }
}

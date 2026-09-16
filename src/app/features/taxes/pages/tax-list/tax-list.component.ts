import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListPageController } from '@shared/utils/list-page';
import { Tax } from '../../models/tax.model';
import { TaxesApiService } from '../../services/taxes-api.service';

/**
 * Read-only tax rate reference list — `GET /taxes`
 * (`Modules/Tax/routes/vendor-api.php`), tenant-scoped server-side.
 *
 * No filters: `TaxController::index` accepts only `per_page`, no
 * search/status query params, so no `app-filter-bar` is rendered here (a
 * dead search box would silently do nothing — CLAUDE.md rule).
 */
@Component({
  selector: 'app-tax-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './tax-list.component.html',
  styleUrl: './tax-list.component.scss',
})
export class TaxListComponent implements OnInit {
  private readonly api = inject(TaxesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private list!: ListPageController<Tax>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }

  readonly columns = translatedComputed<readonly DataTableColumn<Tax>[]>(() => {
    const dash = this.i18n.instant('taxes.emptyValue');

    return [
      { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
      { key: 'code', header: this.i18n.instant('taxes.columns.code') },
      { key: 'name', header: this.i18n.instant('taxes.columns.name') },
      { key: 'rate', header: this.i18n.instant('taxes.columns.rate') },
      {
        key: 'country_name',
        header: this.i18n.instant('taxes.columns.country'),
        cell: (row) => row.country_name || dash,
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  ngOnInit(): void {
    this.list = new ListPageController<Tax>(
      { fetch: (query) => this.api.list(query) },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: Tax): (string | number)[] {
    return ['/taxes', row.id];
  }
}

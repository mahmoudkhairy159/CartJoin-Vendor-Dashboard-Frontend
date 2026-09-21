import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { filter } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { Settlement } from '../../models/settlement.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import { SETTLEMENT_FILTER_SPEC, SettlementFilters } from '../../models/settlement-filters.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SettlementExportDialogComponent } from '../settlement-export-dialog/settlement-export-dialog.component';
import {
  settlementColumns,
  settlementFilters,
  settlementStatusLabels,
  settlementStatusVariant,
} from '../settlement-views';

/**
 * Settlement statements this vendor has been issued. Pure read for list/show;
 * "Export statement" dispatches a fire-and-forget background job
 * (`POST /settlements/export`) rather than navigating to a route.
 */
@Component({
  selector: 'app-settlement-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MoneyPipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-list.component.html',
  styleUrl: './settlement-list.component.scss',
})
export class SettlementListComponent implements OnInit {
  private readonly api = inject(SettlementsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = SETTLEMENT_PERMISSIONS;

  private list!: ListPageController<Settlement, SettlementFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => settlementColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => settlementFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => settlementStatusLabels(this.i18n));

  readonly statusVariant = settlementStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Settlement, SettlementFilters>(
      {
        filters: SETTLEMENT_FILTER_SPEC,
        fetch: (query) => this.api.list(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: Settlement): (string | number)[] {
    return ['/settlements', row.id];
  }

  openExportDialog(): void {
    this.dialog
      .open<SettlementExportDialogComponent, void, boolean>(SettlementExportDialogComponent)
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.toast.success('settlements.export.success'),
        // The dialog owns its own failure messaging; nothing left to say here,
        // but the arm keeps an unexpected stream error from going unhandled.
        error: () => undefined,
      });
  }
}

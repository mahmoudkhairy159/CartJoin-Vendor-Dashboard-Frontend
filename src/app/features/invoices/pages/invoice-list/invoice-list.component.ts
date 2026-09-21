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
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Invoice } from '../../models/invoice.model';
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
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import { INVOICE_FILTER_SPEC, InvoiceFilters } from '../../models/invoice-filters.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { invoiceColumns, invoiceFilters, invoiceStatusLabels, invoiceStatusVariant } from '../invoice-views';
import { InvoiceDetailsDialogComponent } from './invoice-details-dialog.component';

/**
 * Invoices covering at least one line this vendor sold.
 *
 * Pure read: invoices are never vendor-initiated and there is no PDF download
 * endpoint on this guard. `GET /invoices/{id}` does now exist, but nested data
 * (line items, buyer address, totals, the order link) is still surfaced via a
 * read-only dialog opened from a row action — promoting that to a routed
 * `/invoices/:id` page is a deliberate follow-up.
 *
 * The status filter and the search box only started doing anything once
 * `InvoiceRepository::listForVendor` stopped dropping `$filters`.
 */
@Component({
  selector: 'app-invoice-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    MoneyPipe,
    StatusChipComponent,
  ],
  templateUrl: './invoice-list.component.html',
  styleUrl: './invoice-list.component.scss',
})
export class InvoiceListComponent implements OnInit {
  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = inject(MatDialog);

  readonly permissionsMap = INVOICE_PERMISSIONS;

  private list!: ListPageController<Invoice, InvoiceFilters>;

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

  readonly columns = translatedComputed(() => invoiceColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => invoiceFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));

  readonly statusVariant = invoiceStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Invoice, InvoiceFilters>(
      {
        filters: INVOICE_FILTER_SPEC,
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

  viewDetails(invoice: Invoice): void {
    this.dialog
      .open(InvoiceDetailsDialogComponent, { data: { invoice } })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }
}

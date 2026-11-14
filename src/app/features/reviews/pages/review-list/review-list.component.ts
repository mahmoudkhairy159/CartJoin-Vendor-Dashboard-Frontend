import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Review, hasVendorResponse } from '../../models/review.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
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
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import { REVIEW_FILTER_SPEC, ReviewFilters } from '../../models/review-filters.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import {
  reviewColumns,
  reviewFilters,
  reviewStatusLabels,
  reviewStatusVariant,
} from '../review-views';

/**
 * Reviews that touch at least one of this vendor's products.
 *
 * **No create button** — a review is customer-authored, never by a vendor.
 *
 * Also embeddable, scoped to one product, via {@link RELATED_LIST_SCOPE}
 * (`{ productId }`) — the product-detail page's Reviews tab provides it, so
 * this same component backs both the standalone `/reviews` route and that
 * tab. The scope goes in as `fixedFilters`, which are re-applied over the URL
 * query on every request, so a hand-written `?productId=` cannot widen it.
 */
@Component({
  selector: 'app-review-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewListComponent implements OnInit {
  /** Lets a product-detail page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = REVIEW_PERMISSIONS;

  /** The embedded (scoped) presentation hides the toolbar's filter bar and page title. */
  readonly isEmbedded = Boolean(this.relatedScope);

  private list!: ListPageController<Review, ReviewFilters>;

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

  readonly columns = translatedComputed(() => reviewColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => reviewFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('reviews.emptyValue'));

  readonly statusVariant = reviewStatusVariant;

  readonly repliedLabels = translatedComputed(() => ({
    '1': this.i18n.instant('reviews.replied'),
    '0': this.i18n.instant('reviews.awaitingReply'),
  }));

  /**
   * Whether THIS vendor has replied. Prefers the server's own
   * `has_vendor_response` flag over counting `responses` — which the list
   * endpoint does not return per-row anyway, and which would also count a
   * tenant store-reply that is not this vendor's outstanding work.
   */
  replied(row: Review): boolean {
    return hasVendorResponse(row);
  }

  ngOnInit(): void {
    this.list = new ListPageController<Review, ReviewFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: REVIEW_FILTER_SPEC,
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

  detailLink(row: Review): (string | number)[] {
    return ['/reviews', row.id];
  }

  verifiedLabel(row: Review): string {
    return this.i18n.instant(row.is_verified_purchase ? 'reviews.verified' : 'reviews.unverified');
  }
}

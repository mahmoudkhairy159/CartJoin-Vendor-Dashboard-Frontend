import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, forkJoin, of } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListStatus } from '@shared/utils/list-page';
import { Faq, FaqCategory } from '../../models/faq.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { FaqsApiService } from '../../services/faqs-api.service';

/** One FAQ category with its questions, for the accordion's outer loop. */
export interface FaqCategoryGroup {
  category: FaqCategory | null;
  faqs: Faq[];
}

/** A page-worth of `per_page`, large enough that "browse all FAQs" needs no pager (a help page, not an admin list). */
const FAQ_PAGE_SIZE = 200;

/**
 * Vendor-facing Help / FAQs, grouped by category and rendered as an
 * expandable list (`mat-accordion`) — this app's only accordion primitive so
 * far, so it is used directly here rather than duplicated as a new shared
 * component.
 *
 * `Modules/Faqs/routes/vendor-api.php`: `GET faqs`, `GET faq-categories`,
 * both tenant-scoped and gated by their own `vendorPermission:` key. FAQs
 * whose `faq_category` failed to resolve (or is missing) land under an
 * "Uncategorized" bucket rather than being dropped.
 */
@Component({
  selector: 'app-faq-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatExpansionModule,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './faq-list.component.html',
  styleUrl: './faq-list.component.scss',
})
export class FaqListComponent {
  private readonly faqsApi = inject(FaqsApiService);
  private readonly categoriesApi = inject(FaqCategoriesApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<ListStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  /** True when categories failed to load (e.g. missing `faq-categories.show`) — FAQs still render, just uncategorized. */
  readonly categoriesFailed = signal(false);
  private readonly faqs = signal<Faq[]>([]);
  private readonly categories = signal<FaqCategory[]>([]);

  readonly totalCount = computed(() => this.faqs().length);

  readonly groups = computed<FaqCategoryGroup[]>(() => {
    const categoriesById = new Map(this.categories().map((category) => [category.id, category]));
    const byCategory = new Map<number | null, Faq[]>();

    this.faqs().forEach((faq) => {
      const key = faq.faq_category_id ?? null;
      const bucket = byCategory.get(key) ?? [];
      bucket.push(faq);
      byCategory.set(key, bucket);
    });

    const orderedCategoryIds = [...this.categories()]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((category) => category.id);

    const seen = new Set<number>();
    const groups: FaqCategoryGroup[] = [];

    orderedCategoryIds.forEach((categoryId) => {
      const faqsInCategory = byCategory.get(categoryId);
      if (!faqsInCategory || seen.has(categoryId)) {
        return;
      }
      seen.add(categoryId);
      groups.push({ category: categoriesById.get(categoryId) ?? null, faqs: faqsInCategory });
    });

    // Any category id referenced by a FAQ but absent from the category list
    // (e.g. a permission mismatch between the two endpoints), plus the
    // uncategorized bucket, both land at the end rather than being dropped.
    byCategory.forEach((faqsInCategory, categoryId) => {
      if (categoryId !== null && seen.has(categoryId)) {
        return;
      }
      if (categoryId !== null) {
        seen.add(categoryId);
      }
      groups.push({ category: categoryId === null ? null : (categoriesById.get(categoryId) ?? null), faqs: faqsInCategory });
    });

    return groups;
  });

  constructor() {
    this.load();
  }

  retry(): void {
    this.load();
  }

  private load(): void {
    this.status.set('loading');
    this.categoriesFailed.set(false);

    forkJoin({
      faqs: this.faqsApi.list({ per_page: FAQ_PAGE_SIZE }),
      // Category names are a nice-to-have grouping, not the page's core
      // content — a vendor missing `faq-categories.show` (or any transient
      // failure) still sees every FAQ, just under "Uncategorized".
      categories: this.categoriesApi.list({ per_page: FAQ_PAGE_SIZE }).pipe(
        catchError(() => {
          this.categoriesFailed.set(true);
          return of(undefined);
        }),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ faqs, categories }) => {
          this.faqs.set(faqs?.items ?? []);
          this.categories.set(categories?.items ?? []);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { MAX_PAGE_SIZE, offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, forkJoin, of, Subscription } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterBarComponent, FilterBarQuery, FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { ListStatus } from '@shared/utils/list-page';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import { Faq, FaqCategory } from '../../models/faq.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { FaqsApiService } from '../../services/faqs-api.service';

/** One FAQ category with its questions, for the accordion's outer loop. */
export interface FaqCategoryGroup {
  /**
   * `track` identity for the outer `@for`. Derived from the bucket KEY (the
   * `faq_category_id`), never from the resolved category object: an orphaned
   * category id resolves to `category === null` exactly like the genuine
   * uncategorized bucket does, so tracking the object made those two buckets
   * collide on one literal and Angular threw NG0955.
   */
  key: string;
  category: FaqCategory | null;
  /**
   * Heading text: the category lookup when it resolved, else the category name
   * embedded on the FAQ rows themselves (`FaqResource` eager-loads it), else
   * null so the caller falls back to "Uncategorized".
   */
  name: string | null;
  faqs: Faq[];
}

/** `track` key for the one bucket that genuinely has no category id. */
const UNCATEGORIZED_KEY = 'uncategorized';

/**
 * Builds a group from its bucket key, so the key — not the (possibly
 * unresolvable) category object — is what the template tracks.
 */
function buildGroup(
  categoryId: number | null,
  category: FaqCategory | null,
  faqs: Faq[],
): FaqCategoryGroup {
  const embeddedName =
    categoryId === null
      ? null
      : (faqs.find((faq) => faq.faq_category?.name)?.faq_category?.name ?? null);
  return {
    key: categoryId === null ? UNCATEGORIZED_KEY : `category-${categoryId}`,
    category,
    name: category?.name ?? embeddedName,
    faqs,
  };
}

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
    AlertComponent,
    EntityCardComponent,
    FilterBarComponent,
    ListPageComponent,
    PaginatorComponent,
  ],
  templateUrl: './faq-list.component.html',
  styleUrl: './faq-list.component.scss',
})
export class FaqListComponent {
  private readonly faqsApi = inject(FaqsApiService);
  private readonly categoriesApi = inject(FaqCategoriesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly i18n = inject(I18nService);
  private readonly mayViewCategories = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, FAQ_PERMISSIONS.categoriesShow),
  );
  private activeLoad?: Subscription;
  private loadedCategories = false;

  readonly status = signal<ListStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  /** A failed category lookup leaves the FAQ rows and their embedded category names available. */
  readonly categoriesFailed = signal(false);
  readonly page = signal<Paginated<Faq> | null>(null);
  private readonly categories = signal<FaqCategory[]>([]);
  readonly query = signal<FilterBarQuery>({});
  readonly isFiltered = computed(() => Object.keys(this.query()).length > 0);
  readonly categorySource: EntitySelectSource = ({ search, per_page }) =>
    this.categoriesApi.list({ ...offsetPageParams(1, per_page), search });
  readonly filters = computed<readonly FilterDefinition[]>(() => {
    this.i18n.catalogueVersion();
    return this.mayViewCategories()
      ? [{
          kind: 'entity',
          key: 'faqCategoryId',
          label: this.i18n.instant('nav.faqCategories'),
          source: this.categorySource,
        }]
      : [];
  });

  /**
   * Whether a load has ever completed. `app-list-page` keys "keep the stale
   * content, dimmed" off this, so a retry refreshes in place.
   */
  readonly loaded = signal(false);

  readonly totalCount = computed(() => this.page()?.pagination.total ?? 0);

  readonly groups = computed<FaqCategoryGroup[]>(() => {
    const categoriesById = new Map(this.categories().map((category) => [category.id, category]));
    const byCategory = new Map<number | null, Faq[]>();

    (this.page()?.items ?? []).forEach((faq) => {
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
      groups.push(buildGroup(categoryId, categoriesById.get(categoryId) ?? null, faqsInCategory));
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
      groups.push(
        buildGroup(
          categoryId,
          categoryId === null ? null : (categoriesById.get(categoryId) ?? null),
          faqsInCategory,
        ),
      );
    });

    return groups;
  });

  /**
   * The category lookup failed AND the FAQ rows carried no embedded category
   * name either, so at least one real category is rendering as
   * "Uncategorized". Only then is the failure worth telling the reader about.
   */
  readonly categoriesDegraded = computed(
    () =>
      this.categoriesFailed() &&
      this.groups().some((group) => group.key !== UNCATEGORIZED_KEY && group.name === null),
  );

  constructor() {
    this.retry();
    dashboardLanguageChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.retry());
  }

  retry(): void {
    const current = this.page()?.pagination;
    this.load(current?.current_page, current?.per_page, true);
  }

  changePage({ page, per_page }: PaginatorPageEvent): void {
    if (this.status() !== 'loading') {
      this.load(page, per_page);
    }
  }

  applyFilters(query: FilterBarQuery): void {
    const search = typeof query['search'] === 'string' ? query['search'].trim() : '';
    const category = query['faqCategoryId'];
    const faqCategoryId = this.mayViewCategories() && typeof category === 'number' ? category : undefined;
    this.query.set({
      ...(search ? { search } : {}),
      ...(faqCategoryId === undefined ? {} : { faqCategoryId }),
    });
    this.load(1, this.page()?.pagination.per_page);
  }

  private load(page: number | undefined, perPage: number | undefined, refreshCategories = false): void {
    this.activeLoad?.unsubscribe();
    this.status.set('loading');
    const loadCategories = refreshCategories || !this.loadedCategories;
    if (loadCategories) this.categoriesFailed.set(false);

    const { search, faqCategoryId } = this.query();
    this.activeLoad = forkJoin({
      faqs: this.faqsApi.list({
        ...offsetPageParams(page, perPage),
        search: typeof search === 'string' ? search : undefined,
        faqCategoryId: typeof faqCategoryId === 'number' ? faqCategoryId : undefined,
      }),
      categories: loadCategories && this.mayViewCategories()
        ? this.categoriesApi.list(offsetPageParams(1, MAX_PAGE_SIZE)).pipe(
            catchError(() => {
              this.categoriesFailed.set(true);
              return of(undefined);
            }),
          )
        : of(undefined),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ faqs, categories }) => {
          this.page.set(faqs ?? null);
          if (loadCategories) {
            this.categories.set(categories?.items ?? []);
            this.loadedCategories = true;
          }
          this.loaded.set(true);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }
}

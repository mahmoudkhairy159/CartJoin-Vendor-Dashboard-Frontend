import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, forkJoin, of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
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

/** A page-worth of `per_page`, large enough that "browse all FAQs" needs no pager (a help page, not an admin list). */
const FAQ_PAGE_SIZE = 200;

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
    ListPageComponent,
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

  readonly status = signal<ListStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  /** A failed category lookup leaves the FAQ rows and their embedded category names available. */
  readonly categoriesFailed = signal(false);
  private readonly faqs = signal<Faq[]>([]);
  private readonly categories = signal<FaqCategory[]>([]);

  /**
   * Whether a load has ever completed. `app-list-page` keys "keep the stale
   * content, dimmed" off this, so a retry refreshes in place.
   */
  readonly loaded = signal(false);

  readonly totalCount = computed(() => this.faqs().length);

  /** What the server says exists, which can exceed the one page fetched. */
  readonly totalAvailable = signal(0);

  /**
   * There is no pager on this screen, so anything past `FAQ_PAGE_SIZE` is
   * simply not rendered. Tell the reader instead of losing it silently.
   */
  readonly capped = computed(() => this.totalAvailable() > this.totalCount());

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
      categories: this.permissions.has(this.session.vendorAdmin()?.role, FAQ_PERMISSIONS.categoriesShow)
        ? this.categoriesApi.list({ per_page: FAQ_PAGE_SIZE }).pipe(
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
          this.faqs.set(faqs?.items ?? []);
          this.totalAvailable.set(faqs?.pagination.total ?? faqs?.items.length ?? 0);
          this.categories.set(categories?.items ?? []);
          this.loaded.set(true);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}

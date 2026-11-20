import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, Subject, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Faq, FaqCategory } from '../../models/faq.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { FaqsApiService } from '../../services/faqs-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { FaqListComponent } from './faq-list.component';

describe('FaqListComponent', () => {
  const faqsApi = { list: vi.fn() };
  const categoriesApi = { list: vi.fn() };

  const page = <T>(items: T[], total = items.length, current_page = 1, per_page = 20): Paginated<T> => ({
    items,
    pagination: {
      total,
      per_page,
      current_page,
      last_page: Math.max(1, Math.ceil(total / per_page)),
      from: items.length ? (current_page - 1) * per_page + 1 : null,
      to: items.length ? (current_page - 1) * per_page + items.length : null,
    },
  });

  const faq = (id: number, categoryId: number | null, embeddedName?: string): Faq =>
    ({
      id,
      faq_category_id: categoryId,
      question: `Q${id}`,
      answer: `A${id}`,
      sort_order: id,
      faq_category: embeddedName === undefined ? null : { id: categoryId ?? 0, name: embeddedName },
    }) as unknown as Faq;

  const category = (id: number, name: string): FaqCategory => ({
    id,
    name,
    slug: `c-${id}`,
    sort_order: id,
  });

  const build = async (signIn = signInAsOwner): Promise<ComponentFixture<FaqListComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [FaqListComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: FaqsApiService, useValue: faqsApi },
          { provide: FaqCategoriesApiService, useValue: categoriesApi },
        ],
      })
      .compileComponents();

    signIn();
    const fixture = TestBed.createComponent(FaqListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(() => {
    faqsApi.list.mockReset();
    categoriesApi.list.mockReset();
  });

  it('uses embedded categories when staff lack access to the category endpoint', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7, 'Shipping')])));

    const fixture = await build(() => signInWith(['faqs.show']));
    expect(categoriesApi.list).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Shipping');
  });

  // An orphaned category id resolves to `category === null` exactly like the
  // genuine uncategorized bucket does. Tracking the resolved object made both
  // render under the literal 'uncategorized' and Angular threw NG0955.
  it('keeps the orphaned-category and uncategorized buckets on distinct track keys', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 99), faq(2, null)])));
    categoriesApi.list.mockReturnValue(of(page<FaqCategory>([])));

    const fixture = await build();
    const keys = fixture.componentInstance.groups().map((group) => group.key);

    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
    expect(keys).toContain('uncategorized');
    expect(keys).toContain('category-99');
    // Rendering is the actual NG0955 surface: duplicate keys throw here.
    expect(fixture.nativeElement.querySelectorAll('.faq-list__group')).toHaveLength(2);
  });

  it('resolves the heading from the category lookup when it succeeded', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7)])));
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();

    expect(fixture.componentInstance.groups()[0]?.name).toBe('Shipping');
    expect(fixture.componentInstance.categoriesDegraded()).toBe(false);
  });

  // The lookup failing used to be silent AND lossy: every FAQ dropped into
  // "Uncategorized" even though the name travels on the FAQ row itself.
  it('falls back to the name embedded on the FAQ row when the category lookup fails', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7, 'Shipping')])));
    categoriesApi.list.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'nope' })));

    const fixture = await build();
    const component = fixture.componentInstance;

    expect(component.categoriesFailed()).toBe(true);
    expect(component.groups()[0]?.name).toBe('Shipping');
    // Nothing was actually lost, so the reader is not warned about anything.
    expect(component.categoriesDegraded()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="faq-categories-degraded"]')).toBeNull();
  });

  it('surfaces a degradation notice when neither the lookup nor the embedded name resolves', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7)])));
    categoriesApi.list.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'nope' })));

    const fixture = await build();

    expect(fixture.componentInstance.categoriesDegraded()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="faq-categories-degraded"]'),
    ).not.toBeNull();
  });

  it('loads the next page and keeps the current questions visible while it is pending', async () => {
    const pending = new Subject<Paginated<Faq>>();
    faqsApi.list.mockReturnValueOnce(of(page([faq(1, 7)], 21))).mockReturnValueOnce(pending);
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();

    const host: HTMLElement = fixture.nativeElement;
    const categoryLookups = categoriesApi.list.mock.calls.length;
    host.querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')?.click();
    fixture.detectChanges();
    expect(faqsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, per_page: 20 }));
    expect(host.querySelector('[data-testid="faq-1"]')).not.toBeNull();
    expect(host.querySelector('.app-list-page__body')?.getAttribute('aria-busy')).toBe('true');

    pending.next(page([faq(21, 7)], 21, 2));
    pending.complete();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="faq-21"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="faq-1"]')).toBeNull();
    expect(categoriesApi.list).toHaveBeenCalledTimes(categoryLookups);
  });

  it('searches FAQs and their authorized categories and resets to page one', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(26, 7)], 26, 2, 25)));
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();

    const component = fixture.componentInstance;
    component.applyFilters({ search: '  tracking  ', faqCategoryId: 7 });
    expect(faqsApi.list).toHaveBeenLastCalledWith({
      page: 1, per_page: 25, search: 'tracking', faqCategoryId: 7,
    });
    component.categorySource({ search: 'ship', per_page: 100 }).subscribe();
    expect(categoriesApi.list).toHaveBeenLastCalledWith({ page: 1, per_page: 100, search: 'ship' });
  });

  it('distinguishes an empty catalogue from an empty filtered result', async () => {
    faqsApi.list.mockReturnValue(of(page<Faq>([])));
    categoriesApi.list.mockReturnValue(of(page<FaqCategory>([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="faqs-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="faqs-filtered-empty"]')).toBeNull();

    fixture.componentInstance.applyFilters({ search: 'unknown' });
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="faqs-filtered-empty"]')).not.toBeNull();
  });

  it('marks user-authored question and answer text as dir="auto"', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7)])));
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('mat-panel-title')?.getAttribute('dir')).toBe('auto');
    expect(host.querySelector('.faq-list__answer')?.getAttribute('dir')).toBe('auto');
  });
});

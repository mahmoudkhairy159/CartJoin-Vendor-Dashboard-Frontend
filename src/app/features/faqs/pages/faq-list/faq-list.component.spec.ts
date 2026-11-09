import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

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

  const page = <T>(items: T[], total = items.length): Paginated<T> => ({
    items,
    pagination: {
      total,
      per_page: 200,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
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

  // One fixed page of 200 with no pager: question 201 used to be invisible
  // with nothing on screen saying so.
  it('warns when the tenant has more FAQs than the single page it fetched', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7)], 260)));
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();

    expect(fixture.componentInstance.capped()).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="faq-capped"]')).not.toBeNull();
  });

  it('stays quiet when the whole FAQ set fits on the page it fetched', async () => {
    faqsApi.list.mockReturnValue(of(page([faq(1, 7)])));
    categoriesApi.list.mockReturnValue(of(page([category(7, 'Shipping')])));

    const fixture = await build();

    expect(fixture.componentInstance.capped()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="faq-capped"]')).toBeNull();
  });

  // No search, no filters: an empty catalogue is always the true-empty state.
  it('shows the true-empty state and never the filtered-empty one', async () => {
    faqsApi.list.mockReturnValue(of(page<Faq>([])));
    categoriesApi.list.mockReturnValue(of(page<FaqCategory>([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="faqs-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="faqs-filtered-empty"]')).toBeNull();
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

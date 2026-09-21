import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductQuestion } from '../../models/question.model';
import { QuestionsApiService } from '../../services/questions-api.service';
import { QuestionListComponent } from './question-list.component';

describe('QuestionListComponent', () => {
  const api = { list: vi.fn() };

  const emptyPage = (): Paginated<ProductQuestion> => ({
    items: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  });

  const build = async (
    params: Record<string, string> = {},
    scope?: Readonly<Record<string, number>>,
  ): Promise<ComponentFixture<QuestionListComponent>> => {
    const queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [QuestionListComponent],
        providers: [
          provideRouter([{ path: 'questions', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: QuestionsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
          ...(scope ? [{ provide: RELATED_LIST_SCOPE, useValue: scope }] : []),
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(QuestionListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
    api.list.mockReturnValue(of(emptyPage()));
  });

  it('sends no product scope when it is the standalone queue', async () => {
    await build();

    expect(api.list).toHaveBeenCalledWith({});
  });

  describe('embedded under RELATED_LIST_SCOPE', () => {
    it('sends the injected product scope on the request', async () => {
      await build({}, { productId: 42 });

      expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
    });

    it('cannot be overridden by a URL query param', async () => {
      await build({ productId: '7' }, { productId: 42 });

      expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
      expect(api.list).not.toHaveBeenCalledWith(expect.objectContaining({ productId: 7 }));
    });

    it('hides the standalone page title and filter bar', async () => {
      const fixture = await build({}, { productId: 42 });
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('app-filter-bar')).toBeNull();
      expect(host.textContent).toContain('relatedTabs.headings.questions');
    });
  });
});

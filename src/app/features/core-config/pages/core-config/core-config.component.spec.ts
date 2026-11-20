import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Color } from '../../models/color.model';
import { Tag } from '../../models/tag.model';
import { ColorsApiService } from '../../services/colors-api.service';
import { ConfigsApiService } from '../../services/configs-api.service';
import { TagsApiService } from '../../services/tags-api.service';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CoreConfigComponent } from './core-config.component';

describe('CoreConfigComponent', () => {
  const configsApi = { index: vi.fn() };
  const colorsApi = { list: vi.fn() };
  const tagsApi = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = <T>(items: T[], total = items.length, current_page = 1): Paginated<T> => ({
    items,
    pagination: {
      total,
      per_page: 20,
      current_page,
      last_page: Math.max(1, Math.ceil(total / 20)),
      from: items.length ? (current_page - 1) * 20 + 1 : null,
      to: items.length ? (current_page - 1) * 20 + items.length : null,
    },
  });

  const color = (id: number): Color => ({ id, code: `#00000${id}`, title: `C${id}` }) as Color;
  const tag = (id: number): Tag => ({ id, name: `T${id}`, is_active: true }) as unknown as Tag;

  const build = async (
    signIn = signInAsOwner,
    tab?: string,
  ): Promise<ComponentFixture<CoreConfigComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(tab ? { tab } : {}));
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CoreConfigComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({})),
              queryParamMap: queryParamMap$.asObservable(),
            },
          },
          { provide: ConfigsApiService, useValue: configsApi },
          { provide: ColorsApiService, useValue: colorsApi },
          { provide: TagsApiService, useValue: tagsApi },
        ],
      })
      .compileComponents();

    signIn();
    const fixture = TestBed.createComponent(CoreConfigComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    configsApi.index.mockReset().mockReturnValue(of({}));
    colorsApi.list.mockReset().mockReturnValue(of(page<Color>([])));
    tagsApi.list.mockReset().mockReturnValue(of(page<Tag>([])));
  });

  it('loads only the sections granted to the signed-in staff member', async () => {
    const fixture = await build(() => signInWith(['vendor.colors.show']));

    expect(colorsApi.list).toHaveBeenCalledOnce();
    expect(configsApi.index).not.toHaveBeenCalled();
    expect(tagsApi.list).not.toHaveBeenCalled();
    // The tabs are permission-filtered: only the Colors tab exists. Tab
    // labels carry the group title plus the live count badge (one per
    // group, count in the label — see the component's docs), so assert the
    // tab count and title rather than exact label copy.
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('.mat-mdc-tab .mdc-tab__text-label') as NodeListOf<HTMLElement>,
    ).map((label) => label.textContent?.trim() ?? '');
    expect(labels.length).toBe(1);
    expect(labels[0]).toContain('coreConfig.colors.title');
  });

  // A 403/500 in one section used to render an empty state — an error shown
  // as "nothing here", with no way back other than a full page reload.
  it('renders a retryable error state for a section that failed, not an empty state', async () => {
    colorsApi.list.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'nope' })));

    const fixture = await build(signInAsOwner, 'colors');
    const host: HTMLElement = fixture.nativeElement;
    const section = host.querySelector('[data-testid="core-config-colors-error"]');

    expect(section).not.toBeNull();
    expect(section?.tagName.toLowerCase()).toBe('app-error-state');
    expect(host.textContent).toContain('coreConfig.colors.sectionError');
    // The other two sections are unaffected (they are separate tabs).
    expect(host.textContent).not.toContain('coreConfig.tags.sectionError');
  });

  it('retries every section from the failed section’s retry control', async () => {
    colorsApi.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

    const fixture = await build(signInAsOwner, 'colors');
    colorsApi.list.mockReturnValue(of(page([color(1)])));

    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.colorsFailed()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="core-config-colors-error"]')).toBeNull();
  });

  it('pages the active section independently and retains its rows during the request', async () => {
    const pending = new Subject<Paginated<Color>>();
    colorsApi.list.mockReturnValueOnce(of(page([color(1), color(2)], 21))).mockReturnValueOnce(pending);
    tagsApi.list.mockReturnValue(of(page([tag(1)], 1)));

    const fixture = await build(signInAsOwner, 'colors');
    const host: HTMLElement = fixture.nativeElement;

    host.querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')?.click();
    fixture.detectChanges();
    expect(colorsApi.list).toHaveBeenLastCalledWith({ page: 2, per_page: 20 });
    expect(fixture.componentInstance.colorPage()?.items[0]?.id).toBe(1);
    expect(tagsApi.list).toHaveBeenCalledTimes(1);
    expect(configsApi.index).toHaveBeenCalledTimes(1);

    pending.next(page([color(21)], 21, 2));
    pending.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.colorPage()?.items[0]?.id).toBe(21);
    expect(fixture.componentInstance.tagPage()?.items[0]?.id).toBe(1);
  });

  // REQ: the Setting column is localized copy — the raw key never renders.
  // The translate stub echoes keys, so the labels map misses here and the
  // fallback chain is what this test exercises: display_name, then raw key.
  it('renders setting labels from display_name, raw key only as last resort', async () => {
    configsApi.index.mockReturnValue(
      of({
        title_en: { value: 'Platform', display_name: 'Title (English)' },
        auth_user_phone_login_enabled: { value: 1, display_name: 'Auth (User) — Phone login enabled' },
        exotic_unknown_key: { value: 'x', display_name: null },
      }),
    );

    const fixture = await build(signInAsOwner, 'configs');
    const host: HTMLElement = fixture.nativeElement;

    // display_name wins over the raw key for known settings.
    expect(host.textContent).toContain('Title (English)');
    expect(host.textContent).not.toContain('title_en');
    expect(host.textContent).toContain('Auth (User) — Phone login enabled');
    // A setting with no display_name degrades to the raw key, not a blank.
    expect(host.textContent).toContain('exotic_unknown_key');
  });
});

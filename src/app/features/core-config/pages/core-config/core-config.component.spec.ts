import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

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

  const page = <T>(items: T[], total = items.length): Paginated<T> => ({
    items,
    pagination: {
      total,
      per_page: 200,
      current_page: 1,
      last_page: Math.max(1, Math.ceil(total / 200)),
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const color = (id: number): Color => ({ id, code: `#00000${id}`, title: `C${id}` }) as Color;
  const tag = (id: number): Tag => ({ id, name: `T${id}`, is_active: true }) as unknown as Tag;

  const build = async (signIn = signInAsOwner): Promise<ComponentFixture<CoreConfigComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CoreConfigComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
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
    expect(fixture.nativeElement.textContent).toContain('coreConfig.colors.title');
  });

  // A 403/500 in one section used to render an empty state — an error shown
  // as "nothing here", with no way back other than a full page reload.
  it('renders a retryable error state for a section that failed, not an empty state', async () => {
    colorsApi.list.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'nope' })));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const section = host.querySelector('[data-testid="core-config-colors-error"]');

    expect(section).not.toBeNull();
    expect(section?.tagName.toLowerCase()).toBe('app-error-state');
    expect(host.textContent).toContain('coreConfig.colors.sectionError');
    // The other two sections are unaffected.
    expect(host.querySelector('[data-testid="core-config-tags-error"]')).toBeNull();
  });

  it('retries every section from the failed section’s retry control', async () => {
    colorsApi.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

    const fixture = await build();
    colorsApi.list.mockReturnValue(of(page([color(1)])));

    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.colorsFailed()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="core-config-colors-error"]')).toBeNull();
  });

  // One fixed page of 200 with no pager: row 201 would otherwise vanish.
  it('warns when a section holds more rows than the single page it fetched', async () => {
    colorsApi.list.mockReturnValue(of(page([color(1), color(2)], 412)));
    tagsApi.list.mockReturnValue(of(page([tag(1)], 1)));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.colorsCapped()).toBe(true);
    expect(host.querySelector('[data-testid="core-config-colors-capped"]')).not.toBeNull();
    expect(fixture.componentInstance.tagsCapped()).toBe(false);
    expect(host.querySelector('[data-testid="core-config-tags-capped"]')).toBeNull();
  });
});

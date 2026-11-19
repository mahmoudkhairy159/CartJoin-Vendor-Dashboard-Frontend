import { signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateService } from '@ngx-translate/core';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

/** Only the keys listed here resolve; everything else answers the key itself. */
function provideTranslateWith(catalogue: Record<string, string>) {
  return {
    provide: TranslateService,
    useValue: {
      addLangs: () => undefined,
      setFallbackLang: () => of({}),
      use: () => of({}),
      get: (key: string) => of(key),
      stream: (key: string) => of(key),
      instant: (key: string) => catalogue[key] ?? key,
      translate: (key: string) => () => catalogue[key] ?? key,
      onLangChange: of({}),
      onTranslationChange: of({}),
      onDefaultLangChange: of({}),
      onTranslationRefresh: of(undefined),
      currentLang: 'en',
    },
  };
}

describe('ReportViewComponent', () => {
  const api = { read: vi.fn(), startExport: vi.fn(), exportStatus: vi.fn() };

  const payload = {
    available: true,
    period_start: '2026-01-01',
    period_end: '2026-01-01',
    data: {
      paid_total: '1200.00',
      by_status: [
        { status: 'paid', total: '900.00' },
        { status: 'pending', total: '300.00' },
      ],
    },
  };

  const build = async (
    translate = provideTranslateStub(),
  ): Promise<ComponentFixture<ReportViewComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportViewComponent],
        providers: [
          provideRouter([{ path: 'reports/:type', children: [] }]),
          provideNoopAnimations(),
          translate,
          { provide: ReportsApiService, useValue: api },
          {
            provide: ActivatedRoute,
            useValue: { paramMap: of(convertToParamMap({ type: 'revenue' })) },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.read.mockReset();
    api.startExport.mockReset();
    api.exportStatus.mockReset();
    api.read.mockReturnValue(of(payload));
  });

  // A6: the last raw <table> anywhere under src/app/features.
  it('renders a generator table through app-data-table', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('table.reports__table')).toBeNull();
    expect(host.textContent).toContain('900.00');
    expect(host.textContent).toContain('300.00');
  });

  it('gives the generator table an accessible name', async () => {
    const fixture = await build();
    const table = fixture.nativeElement.querySelector('app-data-table table');

    // No catalogue entry in the default stub, so the humanised fallback wins.
    expect(table?.getAttribute('aria-label')).toBe('by status');
  });

  // The keys are the generator's own snake_case English; showing them raw in
  // both locales is what the dictionary replaces.
  it('prefers a translated metric label over the humanised key', async () => {
    const fixture = await build(
      provideTranslateWith({
        'reports.metrics.paid_total': 'Paid total (translated)',
      }),
    );

    expect(fixture.nativeElement.textContent).toContain('Paid total (translated)');
  });

  it('falls back to the humanised key when the metric is not catalogued', async () => {
    const fixture = await build();

    expect(fixture.nativeElement.textContent).toContain('paid total');
  });

  // `toISOString()` is UTC: for anyone behind UTC the default period was
  // tomorrow's date for part of their day, which can never match a snapshot.
  it('defaults the period to the reader s own local date', async () => {
    const fixture = await build();
    const now = new Date();
    const expected = `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`;

    expect(fixture.componentInstance.from()).toBe(expected);
    expect(fixture.componentInstance.to()).toBe(expected);
  });
});

describe('Profit fee/balance semantics with real localized catalogs', () => {
  it.each(['en', 'ar'] as const)(
    'renders %s fee reversals, signed manual balance and subtotal explanation separately',
    async (locale) => {
      await TestBed.configureTestingModule({
        imports: [ReportViewComponent],
        providers: [
          provideRouter([]),
          provideNoopAnimations(),
          provideTranslateService({ lang: 'en' }),
          {
            provide: I18nService,
            useFactory: (translations: TranslateService) => ({
              language: signal(locale),
              catalogueVersion: signal(0),
              instant: (key: string) => translations.instant(key),
            }),
            deps: [TranslateService],
          },
          {
            provide: ReportsApiService,
            useValue: {
              read: () =>
                of({
                  report_type: 'profit',
                  available: true,
                  data: {
                    commission_charged: '8.00',
                    vendor_earnings: '92.00',
                    manual_vendor_adjustments: '-4.25',
                    manual_vendor_adjustment_count: 2,
                  },
                }),
            },
          },

          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ type: 'profit' })),
              queryParamMap: of(convertToParamMap({})),
              queryParams: of({}),
              snapshot: {
                paramMap: convertToParamMap({ type: 'profit' }),
                queryParamMap: convertToParamMap({}),
              },
            },
          },
        ],
      }).compileComponents();
      const translations = TestBed.inject(TranslateService);
      translations.setTranslation('en', EN);
      translations.setTranslation('ar', AR);
      translations.use(locale);
      signInAsOwner();
      const fixture = TestBed.createComponent(ReportViewComponent);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain(
        locale === 'en' ? 'Net commission fees charged' : 'صافي رسوم العمولة المخصومة',
      );
      expect(text).toContain(
        locale === 'en' ? 'Manual vendor balance adjustments' : 'تسويات رصيد المورد اليدوية',
      );
      expect(text).toContain('-4.25');
      const basis = fixture.nativeElement.querySelector('[data-testid="profit-basis"]');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'not a cash balance or payment instruction'
          : 'ليست رصيدًا نقديًا أو أمرًا بالدفع',
      );
      expect(text).not.toContain('manual_vendor_adjustments');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'Product costs and operating costs are not deducted'
          : 'لا تُخصم منها تكلفة البضائع أو تكاليف التشغيل',
      );
    },
  );
});

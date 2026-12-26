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

import { WorkspaceStore } from '@core/auth/workspace.store';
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
            useValue: {
              paramMap: of(convertToParamMap({ type: 'revenue' })),
              queryParamMap: of(convertToParamMap({})),
              snapshot: {
                paramMap: convertToParamMap({ type: 'revenue' }),
                queryParamMap: convertToParamMap({}),
              },
            },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([{ tenantId: 7, name: 'Workspace' }]);
    workspace.selectWorkspace(7);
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

describe('ReportViewComponent — private export download & workspace reset', () => {
  const jobId = '11111111-1111-4111-8111-111111111111';
  const downloadApi = {
    read: vi.fn(),
    startExport: vi.fn(),
    exportStatus: vi.fn(),
    download: vi.fn(),
  };

  const readyStatus = { status: 'ready', expires_at: '2026-11-20T10:00:00+00:00' };

  /** Lets `timer(0, POLL_INTERVAL_MS)` deliver its first tick. */
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  async function setUp(): Promise<ComponentFixture<ReportViewComponent>> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReportViewComponent],
        providers: [
          provideRouter([{ path: 'reports/:type', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ReportsApiService, useValue: downloadApi },
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ type: 'revenue' })),
              queryParamMap: of(convertToParamMap({})),
              snapshot: {
                paramMap: convertToParamMap({ type: 'revenue' }),
                queryParamMap: convertToParamMap({}),
              },
            },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    TestBed.inject(WorkspaceStore).setWorkspaces([{ tenantId: 7, name: 'Market A' }]);
    downloadApi.read.mockReturnValue(of({ available: true, data: {} }));
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  /** Drives an export from dispatch to `ready`. */
  async function runExportToReady(fixture: ComponentFixture<ReportViewComponent>): Promise<void> {
    downloadApi.startExport.mockReturnValue(of({ job_id: jobId }));
    downloadApi.exportStatus.mockReturnValue(of(readyStatus));

    const exportButton = fixture.nativeElement.querySelector(
      '[data-testid="export-report"]',
    ) as HTMLButtonElement | null;
    exportButton?.click();
    await tick();
    fixture.detectChanges();
    await tick();
    fixture.detectChanges();
  }

  beforeEach(() => {
    downloadApi.read.mockReset();
    downloadApi.startExport.mockReset();
    downloadApi.exportStatus.mockReset();
    downloadApi.download.mockReset();
  });

  it('offers a download button — never an anchor — and fetches the artifact by job id', async () => {
    const fixture = await setUp();
    await runExportToReady(fixture);

    const host = fixture.nativeElement as HTMLElement;
    const download = host.querySelector('[data-testid="report-export-download"]');
    expect(download).not.toBeNull();
    // No server-named URL and no public anchor anywhere in the status area.
    expect(host.querySelector('a[target="_blank"]')).toBeNull();
    expect(host.querySelector('[data-testid="report-export-status"]')?.textContent).not.toContain(
      'http',
    );

    (download as HTMLButtonElement).click();
    expect(downloadApi.download).toHaveBeenCalledWith(jobId);
  });

  it('drops a finished export when the workspace signal changes and re-reads the new workspace', async () => {
    const fixture = await setUp();
    await runExportToReady(fixture);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="report-export-download"]',
      ),
    ).not.toBeNull();
    const readsAfterSetup = downloadApi.read.mock.calls.length;

    // The workspace is a signal change, not only a route: the screen must
    // reset even though no navigation happens here.
    const workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([
      { tenantId: 7, name: 'Market A' },
      { tenantId: 9, name: 'Market B' },
    ]);
    workspace.selectWorkspace(9);
    fixture.detectChanges();

    // The job queued under workspace 7 must vanish, and the snapshot must be
    // re-read under workspace 9.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="report-export-download"]',
      ),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="report-export-status"]'),
    ).toBeNull();
    expect(downloadApi.read.mock.calls.length).toBeGreaterThan(readsAfterSetup);
  });

  it('drops a finished export when the period changes so no stale artifact is offered', async () => {
    const fixture = await setUp();
    await runExportToReady(fixture);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="report-export-download"]',
      ),
    ).not.toBeNull();

    fixture.componentInstance.setPeriod('monthly');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="report-export-download"]',
      ),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="report-export-status"]'),
    ).toBeNull();
  });
});

describe('Localized financial report snapshots', () => {
  async function render(
    locale: 'en' | 'ar',
    type: 'profit' | 'revenue',
    data: Record<string, unknown>,
  ) {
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
                report_type: type,
                available: true,
                data,
              }),
          },
        },

        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ type })),
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
            snapshot: {
              paramMap: convertToParamMap({ type }),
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
    const workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([{ tenantId: 7, name: 'Workspace' }]);
    workspace.selectWorkspace(7);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it.each(['en', 'ar'] as const)(
    'keeps %s revenue in its currency and labels payment and refund amounts',
    async (locale) => {
      const host = await render(locale, 'revenue', {
        paid_total: '105.00',
        refunded_total: '10.25',
        net_revenue: '94.75',
        order_count: 4,
        by_currency: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            paid_total: '100.00',
            payment_count: 3,
            gross_by_provider: { bank_transfer: '45.25', paymob: '54.75' },
            refunded_total: '3.00',
            refunded_by_rail: { external: '0.00', wallet: '2.00', gift_card: '1.00' },
            net_revenue: '97.00',
            net_external: '100.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            paid_total: '5.00',
            payment_count: 1,
            gross_by_provider: [],
            refunded_total: '7.25',
            refunded_by_rail: { external: '7.25', wallet: '0.00', gift_card: '0.00' },
            net_revenue: '-2.25',
            net_external: '-2.25',
          },
        ],
      });
      const ar = locale === 'ar';
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(
        ar ? 'الإيرادات حسب العملة' : 'Revenue by currency',
      );
      expect(table?.textContent).toContain(
        ar ? 'صافي المدفوعات الخارجية' : 'Net external payments',
      );
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      const egp = rows[0]?.textContent;
      expect(egp).toContain('EGP');
      expect(egp).toContain(ar ? 'تحويل بنكي' : 'Bank transfer');
      expect(egp).toMatch(/(?:تحويل بنكي|Bank transfer)\s+45\.25/);
      expect(egp).toContain(ar ? 'بطاقة هدايا' : 'Gift card');
      expect(egp).toContain(ar ? 'المحفظة' : 'Wallet');
      expect(egp).toContain('2.00');
      expect(egp).not.toContain('{');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('-2.25');
      expect(
        [...rows[1]!.querySelectorAll('bdi[dir=ltr]')].some(
          (value) => value.textContent?.trim() === '-2.25',
        ),
      ).toBe(true);
      expect(rows[1]?.textContent).not.toContain('45.25');
      expect(rows[1]?.textContent).not.toContain('[]');
      for (const mixed of ['105.00', '10.25', '94.75']) {
        expect(host.textContent).not.toContain(mixed);
      }
      expect(host.textContent).toContain((ar ? AR : EN).reports.metrics.order_count);
    },
  );

  it('retains a retired provider and identifies a single currency without a code', async () => {
    const host = await render('en', 'revenue', {
      paid_total: '17.95',
      by_currency: [
        {
          currency_id: 37,
          currency_code: null,
          paid_total: '17.95',
          payment_count: 1,
          gross_by_provider: { legacy_method: '17.95' },
          refunded_total: '0.00',
          refunded_by_rail: {},
          net_revenue: '17.95',
          net_external: '17.95',
        },
      ],
    });
    const row = host.querySelector('tbody tr');
    expect(row?.textContent).toContain('#37');
    expect(row?.textContent).toContain('legacy method');
    expect(row?.textContent).toContain('17.95');
    expect(row?.textContent).not.toContain('[object Object]');
    expect(row?.textContent).not.toContain('reports.');
  });

  it('keeps legacy revenue without a currency breakdown', async () => {
    const host = await render('en', 'revenue', { paid_total: '122.50' });
    expect(host.textContent).toContain('122.50');
    expect(host.querySelector('table')).toBeNull();
  });

  it.each(['en', 'ar'] as const)(
    'renders %s fee reversals, signed manual balance and recorded transfers by currency',
    async (locale) => {
      const host = await render(locale, 'profit', {
        currency_rows: [
          {
            currency_id: 1,
            currency_code: 'EGP',
            net_commission: '8.00',
            commission_adjustments: '-2.00',
            manual_vendor_adjustments: '-4.25',
            pending_refund_effect_count: 0,
            vendor_paid: '40.00',
          },
          {
            currency_id: 2,
            currency_code: 'USD',
            net_commission: null,
            commission_adjustments: '0.00',
            manual_vendor_adjustments: '1.75',
            pending_refund_effect_count: 1,
            vendor_paid: '13.20',
          },
        ],
      });
      const labels = (locale === 'ar' ? AR : EN).reports.metrics;
      const table = host.querySelector('table');
      expect(table?.getAttribute('aria-label')).toBe(labels.currency_rows);
      expect(table?.textContent).toContain(labels.commission_adjustments);
      expect(table?.textContent).toContain(labels.manual_vendor_adjustments);
      expect(table?.textContent).toContain(labels.vendor_paid);
      expect(table?.textContent).toContain(labels.pending_refund_effect_count);
      const rows = [...(table?.querySelectorAll('tbody tr') ?? [])];
      expect(rows).toHaveLength(2);
      expect(rows[0]?.textContent).toContain('EGP');
      expect(rows[0]?.textContent).toContain('-4.25');
      expect(rows[0]?.textContent).toContain('40.00');
      expect(rows[1]?.textContent).toContain('USD');
      expect(rows[1]?.textContent).toContain('1.75');
      expect(rows[1]?.textContent).toContain('13.20');
      expect(rows[1]?.textContent).not.toContain('8.00');
      const basis = host.querySelector('[data-testid="profit-basis"]');
      expect(basis?.textContent).toContain(
        locale === 'en'
          ? 'Statement movement excludes carried balances.'
          : 'لا تشمل حركة الكشف الأرصدة المرحلة.',
      );
    },
  );
});

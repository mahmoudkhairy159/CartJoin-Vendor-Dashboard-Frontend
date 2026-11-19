import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Subject, of } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { ReportPayload } from '@domain/models/report.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

// Regression: the snapshot read is owned by the screen — a late response from
// a superseded workspace's reload must never overwrite the new workspace's
// record, resurrect a record after workspace loss, or set the error state
// from a stale callback.
describe('ReportViewComponent workspace snapshot-read cancellation', () => {
  const stalePayload: ReportPayload = {
    report_type: 'revenue',
    available: true,
    data: { paid_total: '11.00' },
  };
  const freshPayload: ReportPayload = {
    report_type: 'revenue',
    available: true,
    data: { paid_total: '22.00' },
  };

  function setUp() {
    const staleRead = new Subject<ReportPayload>();
    const freshRead = new Subject<ReportPayload>();
    const queue: Subject<ReportPayload>[] = [staleRead, freshRead];
    TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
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
        {
          provide: ReportsApiService,
          useValue: {
            read: () => queue.shift() ?? NEVER,
            startExport: () => NEVER,
            exportStatus: () => NEVER,
            download: () => NEVER,
          },
        },
      ],
    });
    signInAsOwner();
    const workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([
      { tenantId: 1, name: 'First workspace' },
      { tenantId: 2, name: 'Second workspace' },
    ]);
    workspace.selectWorkspace(1);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    return { fixture, workspace, staleRead, freshRead };
  }

  it('discards a late snapshot response from the previous workspace', () => {
    const { fixture, workspace, staleRead, freshRead } = setUp();
    expect(staleRead.observed).toBe(true);

    workspace.selectWorkspace(2);
    staleRead.next(stalePayload);
    expect(fixture.componentInstance.record()).toBeNull();

    fixture.detectChanges();
    expect(staleRead.observed).toBe(false);

    staleRead.next(stalePayload);
    expect(fixture.componentInstance.record()).toBeNull();

    freshRead.next(freshPayload);
    expect(fixture.componentInstance.record()).toEqual(freshPayload);

    staleRead.error({ message: 'boom', statusCode: 500 });
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.errorMessage()).toBe('errors.generic');
    fixture.destroy();
  });

  it('cancels the in-flight snapshot read when the workspace is lost', () => {
    const { fixture, workspace, staleRead } = setUp();
    workspace.clear();
    fixture.detectChanges();
    expect(workspace.activeTenantId()).toBeNull();
    expect(fixture.componentInstance.record()).toBeNull();

    expect(staleRead.observed).toBe(false);
    staleRead.next(stalePayload);
    expect(fixture.componentInstance.record()).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    fixture.destroy();
  });

  it('cancels the in-flight snapshot read on destruction', () => {
    const { fixture, staleRead } = setUp();
    fixture.destroy();
    expect(staleRead.observed).toBe(false);
  });
});

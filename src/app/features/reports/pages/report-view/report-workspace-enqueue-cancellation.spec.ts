import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Subject, of } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

// Root-owned boundary regression: workspace B must not adopt a job queued
// under workspace A merely because its initial POST answered late.
describe('ReportViewComponent workspace enqueue cancellation', () => {
  it('discards a late enqueue response after switching workspace', () => {
    const enqueue = new Subject<{ job_id: string }>();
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
            read: () => of({ available: true, data: { paid_total: '1.00' } }),
            startExport: () => enqueue,
            exportStatus: () => NEVER,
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
    fixture.componentInstance.startExport();
    expect(enqueue.observed).toBe(true);

    workspace.selectWorkspace(2);
    fixture.detectChanges();
    const cancelledBeforeReply = !enqueue.observed;
    enqueue.next({ job_id: '12345678-1234-4234-9234-123456789abc' });
    enqueue.complete();

    expect(fixture.componentInstance.exportJobId()).toBeNull();
    expect(cancelledBeforeReply).toBe(true);
    expect(fixture.componentInstance.exportStatus()).toBeNull();
    expect(fixture.componentInstance.exporting()).toBe(false);
    fixture.destroy();
  });
});

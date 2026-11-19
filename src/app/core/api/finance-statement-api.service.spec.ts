import { TestBed } from '@angular/core/testing';
import { NEVER, defer, delay, of, throwError } from 'rxjs';

import { ApiClient } from './api-client.service';
import { ExportJobService, ExportJobState } from './export-job.service';
import { FinanceStatementApi } from './finance-statement-api.service';

describe('FinanceStatementApi status polling', () => {
  const jobId = 'd8630e1c-58a9-49dc-bc30-76c0f00be22b';
  const statusPath = `commissions/exports/${jobId}`;
  const ready = { job_id: jobId, status: 'ready' };
  const get = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: { get } }] });
  });

  afterEach(() => vi.useRealTimers());

  function watchStatus(): ExportJobState[] {
    const source = TestBed.inject(FinanceStatementApi).source('commissions', () => ({
      currency_id: 1,
      from: '2026-11-18',
      to: '2026-11-20',
    }));
    const states: ExportJobState[] = [];
    TestBed.inject(ExportJobService)
      .pollStatus(jobId, source.status)
      .subscribe((state) => states.push(state));
    return states;
  }

  it('waits for a healthy status request across a polling tick', () => {
    get.mockReturnValue(of(ready).pipe(delay(4_000)));
    const states = watchStatus();

    vi.advanceTimersByTime(3_000);
    expect(get).toHaveBeenCalledExactlyOnceWith(statusPath);
    expect(states).toEqual([]);

    vi.advanceTimersByTime(1_000);
    expect(states).toMatchObject([{ phase: 'ready', jobId, pollCount: 1 }]);
  });

  it('retries a timed-out status request for the same export', () => {
    const request = vi.fn().mockReturnValueOnce(NEVER).mockReturnValueOnce(of(ready));
    get.mockReturnValue(defer(request));
    const states = watchStatus();

    vi.advanceTimersByTime(10_250);

    expect(get).toHaveBeenCalledExactlyOnceWith(statusPath);
    expect(request).toHaveBeenCalledTimes(2);
    expect(states).toMatchObject([{ phase: 'ready', jobId, pollCount: 1 }]);
  });

  it('leaves the original job available to check again after both requests time out', () => {
    get.mockReturnValueOnce(NEVER).mockReturnValueOnce(of(ready));
    const states = watchStatus();

    vi.advanceTimersByTime(20_250);
    expect(states).toMatchObject([{ phase: 'timeout', jobId, pollCount: 1 }]);

    const rechecked = watchStatus();
    vi.advanceTimersByTime(0);
    expect(get.mock.calls).toEqual([[statusPath], [statusPath]]);
    expect(rechecked).toMatchObject([{ phase: 'ready', jobId, pollCount: 1 }]);
  });

  it.each([403, 404])(
    'keeps HTTP %i terminal without retrying the status request',
    (statusCode) => {
      const request = vi.fn(() =>
        throwError(() => ({ statusCode, message: 'Export unavailable.' })),
      );
      get.mockReturnValue(defer(request));
      const states = watchStatus();

      vi.advanceTimersByTime(20_250);

      expect(request).toHaveBeenCalledTimes(1);
      expect(states).toMatchObject([{ phase: 'expired', jobId, error: { statusCode } }]);
    },
  );
});

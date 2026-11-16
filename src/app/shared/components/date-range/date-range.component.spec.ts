import { registerLocaleData } from '@angular/common';
import ar from '@angular/common/locales/ar';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DateRangeComponent } from './date-range.component';
import { formatBackendUtcDateRange } from '@shared/utils/date-range';

describe('DateRangeComponent', () => {
  it('renders compact dates and keeps seconds and timezone in its title', () => {
    TestBed.configureTestingModule({ imports: [DateRangeComponent] });
    const fixture = TestBed.createComponent(DateRangeComponent);
    fixture.componentRef.setInput('start', '2026-10-01T10:12:13Z');
    fixture.componentRef.setInput('end', '2026-11-30T14:15:16Z');
    fixture.detectChanges();
    const value: HTMLElement = fixture.nativeElement.querySelector('bdi');
    expect(value.textContent).toBe('1 Oct – 30 Nov 2026');
    expect(value.title).toContain('10:12:13');
    expect(value.title).toContain('2:15:16');
    expect(value.title).toContain('GMT');
  });

  it('keeps both years across a year boundary and preserves open bounds', () => {
    expect(formatBackendUtcDateRange('2026-12-01', '2027-01-31', 'en')).toBe(
      '1 Dec 2026 – 31 Jan 2027',
    );
    expect(formatBackendUtcDateRange(null, '2026-11-30', 'en', 'No start')).toBe(
      'No start – 30 Nov 2026',
    );
    expect(formatBackendUtcDateRange('invalid', null, 'en', '—', 'No end')).toBe('— – No end');
  });

  it('localizes the range and timestamp title in Arabic', () => {
    registerLocaleData(ar);
    TestBed.configureTestingModule({
      imports: [DateRangeComponent],
      providers: [{ provide: LOCALE_ID, useValue: 'ar' }],
    });
    const fixture = TestBed.createComponent(DateRangeComponent);
    fixture.componentRef.setInput('start', '2026-10-01');
    fixture.componentRef.setInput('end', '2026-11-30');
    fixture.detectChanges();
    const value: HTMLElement = fixture.nativeElement.querySelector('bdi');
    expect(value.textContent).toBe('1 أكتوبر – 30 نوفمبر 2026');
    expect(value.title).toContain('أكتوبر');
    expect(value.title).toContain('نوفمبر');
  });
});

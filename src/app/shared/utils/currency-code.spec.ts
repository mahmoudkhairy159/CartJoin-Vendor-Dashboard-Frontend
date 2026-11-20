import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';

import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { currencyCodeForRecord } from './currency-code';

describe('currencyCodeForRecord', () => {
  const lookupCode = vi.fn();
  const record = () =>
    signal<{
      currency_id: number | null;
      currency?: { code: string | null } | null;
    } | null>(null);

  beforeEach(() => {
    lookupCode.mockReset().mockImplementation((id: number) => of(id === 1 ? 'EGP' : null));
    TestBed.configureTestingModule({
      providers: [{ provide: CurrencyLookupService, useValue: { code: lookupCode } }],
    });
  });

  it('prefers the payload code without requesting a lookup', () => {
    const current = record();
    current.set({ currency_id: 1, currency: { code: ' USD ' } });
    const code = TestBed.runInInjectionContext(() => currencyCodeForRecord(current));
    TestBed.tick();
    expect(code()).toBe('USD');
    expect(lookupCode).not.toHaveBeenCalled();
  });

  it('resolves a missing or blank embed from the exact id', () => {
    const current = record();
    current.set({ currency_id: 1, currency: { code: ' ' } });
    const code = TestBed.runInInjectionContext(() => currencyCodeForRecord(current));
    TestBed.tick();
    expect(code()).toBe('EGP');
    expect(lookupCode).toHaveBeenCalledWith(1);
  });

  it('does not carry the previous record currency into another record', () => {
    const current = record();
    current.set({ currency_id: 1 });
    const code = TestBed.runInInjectionContext(() => currencyCodeForRecord(current));
    TestBed.tick();
    expect(code()).toBe('EGP');

    const pending = new Subject<string | null>();
    lookupCode.mockReturnValue(pending);
    current.set({ currency_id: 2 });
    expect(code()).toBeNull();
    TestBed.tick();
    pending.next('USD');
    expect(code()).toBe('USD');
  });

  it('leaves unknown IDs and unavailable lookup codes absent', () => {
    const current = record();
    current.set({ currency_id: 99 });
    const code = TestBed.runInInjectionContext(() => currencyCodeForRecord(current));
    TestBed.tick();
    expect(code()).toBeNull();

    lookupCode.mockReturnValue(throwError(() => new Error('Lookup unavailable')));
    current.set({ currency_id: 2 });
    TestBed.tick();
    expect(code()).toBeNull();
  });
});

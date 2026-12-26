import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GeoCascadeComponent } from './geo-cascade.component';

describe('GeoCascadeComponent', () => {
  function render(saved = false) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideTranslateStub(),
      ],
    });
    const fixture = TestBed.createComponent(GeoCascadeComponent);
    const country = new FormControl<number | null>(saved ? 12 : null);
    const state = new FormControl<number | null>(saved ? 34 : null);
    const city = new FormControl<number | null>(saved ? 77 : null);
    fixture.componentRef.setInput('countryControl', country);
    fixture.componentRef.setInput('stateControl', state);
    fixture.componentRef.setInput('cityControl', city);
    TestBed.tick();
    return {
      country,
      state,
      city,
      cascade: fixture.componentInstance,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('clears the saved city even when the operator changes country before touching the state', () => {
    const { country, state, city } = render(true);
    expect(city.value).toBe(77);
    country.markAsDirty();
    country.setValue(13);

    expect(state.value).toBeNull();
    expect(city.disabled).toBe(true);
    expect(city.getRawValue()).toBeNull();
  });

  it('does not request child lists until a parent is selected', () => {
    const { http } = render();
    http.expectNone((request) => /area\/(states|cities)$/.test(request.url));
  });

  it('does not send a saved ID placeholder as a search', () => {
    const { http } = render(true);
    http.expectNone((request) => request.params.has('search'));
  });
});

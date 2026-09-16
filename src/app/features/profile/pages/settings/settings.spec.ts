import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { throwError } from 'rxjs';

import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  const api = { changePassword: vi.fn(), deleteAccount: vi.fn() };

  const build = async (): Promise<ComponentFixture<SettingsComponent>> => {
    api.changePassword.mockReset();
    api.deleteAccount.mockReset();
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [SettingsComponent],
        providers: [
          provideRouter([]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ProfileApiService, useValue: api },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    return fixture;
  };

  it('maps 401 to the old_password field', async () => {
    const fixture = await build();
    api.changePassword.mockReturnValue(throwError(() => ({ statusCode: 401, message: 'Wrong' })));
    const component = fixture.componentInstance;
    component.form.setValue({
      old_password: 'old',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });

    component.submit();

    expect(component.oldPasswordError()).toBe('accountSettings.changePassword.currentIncorrect');
  });

  // A submit that failed client-side used to leave focus on the button, so a
  // keyboard or screen-reader user had no cue which of the three fields to fix.
  it('moves focus to the first invalid field on a client-side failure', async () => {
    const fixture = await build();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    document.body.appendChild(host);

    component.form.setValue({
      old_password: '',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });
    component.submit();
    await fixture.whenStable();

    expect(api.changePassword).not.toHaveBeenCalled();
    expect(component.message()).toBe('validation.summary');
    const focused = document.activeElement as HTMLElement | null;
    expect(focused?.closest('[formcontrolname]')?.getAttribute('formcontrolname')).toBe(
      'old_password',
    );

    host.remove();
  });

  it('marks every password field as required', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    for (const name of ['old_password', 'password', 'password_confirmation']) {
      const field = host.querySelector(`[formcontrolname="${name}"]`);
      expect(field?.querySelector('label span')?.textContent, name).toBe('*');
      expect(field?.querySelector('input')?.required, name).toBe(true);
    }
  });

  it('does not treat a dirty-but-succeeded form as an unsaved-changes risk', async () => {
    const fixture = await build();
    api.changePassword.mockReturnValue({ subscribe: (observer: { next: () => void }) => observer.next() });
    const component = fixture.componentInstance;
    component.form.setValue({
      old_password: 'old',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });

    component.submit();

    expect(component.hasUnsavedChanges()).toBe(false);
  });
});

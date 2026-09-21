import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ToastService } from '@core/notifications/toast.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  const api = { changePassword: vi.fn(), deleteAccount: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const dialog = { open: vi.fn() };

  const build = async (): Promise<ComponentFixture<SettingsComponent>> => {
    api.changePassword.mockReset();
    api.deleteAccount.mockReset();
    toast.success.mockReset();
    dialog.open.mockReset();
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [SettingsComponent],
        providers: [
          provideRouter([]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ProfileApiService, useValue: api },
          { provide: ToastService, useValue: toast },
          { provide: MatDialog, useValue: dialog },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    return fixture;
  };

  /** A signed-in admin (the danger zone needs an email to type-to-confirm) whose dialog answers `confirmed`. */
  const armDeletion = (confirmed: boolean): void => {
    TestBed.inject(SessionStore).setVendorAdmin({ email: 'vendor@example.test' } as never);
    dialog.open.mockReturnValue({ afterClosed: () => of(confirmed) });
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
    api.changePassword.mockReturnValue(of(undefined));
    const component = fixture.componentInstance;
    component.form.setValue({
      old_password: 'old',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });

    component.submit();

    expect(component.succeeded()).toBe(true);
    expect(component.message()).toBe('accountSettings.changePassword.changed');
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  // Success used to be inferred by comparing the *error* slot to a translation
  // key; a failure whose server message happened to match would have read as a
  // success. Success is now its own state.
  it('reports a failed password change as a failure, not a success', async () => {
    const fixture = await build();
    api.changePassword.mockReturnValue(
      throwError(() => ({ statusCode: 422, message: 'accountSettings.changePassword.changed' })),
    );
    const component = fixture.componentInstance;
    component.form.setValue({
      old_password: 'old',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });

    component.submit();

    expect(component.succeeded()).toBe(false);
  });

  // The deletion call had no `next` arm at all: the account went away and the
  // operator was left sitting on a settings page for an account that no longer
  // existed — no sign-out, no redirect, no confirmation.
  it('signs out, redirects and confirms after the account is deleted', async () => {
    const fixture = await build();
    armDeletion(true);
    api.deleteAccount.mockReturnValue(of(undefined));
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true as never);
    const component = fixture.componentInstance;
    component.form.controls.old_password.setValue('old');
    component.form.markAsDirty();

    component.deleteAccount();

    expect(api.deleteAccount).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('accountSettings.dangerZone.deleted');
    expect(navigate).toHaveBeenCalledWith('/auth/logout');
    // The unsaved-changes guard must not be able to block the redirect.
    expect(component.hasUnsavedChanges()).toBe(false);
    expect(component.deleting()).toBe(false);
  });

  it('keeps the operator on the page with an error when the deletion fails', async () => {
    const fixture = await build();
    armDeletion(true);
    api.deleteAccount.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true as never);
    const component = fixture.componentInstance;

    component.deleteAccount();

    expect(navigate).not.toHaveBeenCalled();
    expect(component.succeeded()).toBe(false);
    expect(component.message()).toBe('errors.server');
    // Re-armable rather than stuck in a permanent "deleting…" state.
    expect(component.deleting()).toBe(false);
  });

  it('does nothing when the type-to-confirm dialog is dismissed', async () => {
    const fixture = await build();
    armDeletion(false);
    api.deleteAccount.mockReturnValue(of(undefined));

    fixture.componentInstance.deleteAccount();

    expect(api.deleteAccount).not.toHaveBeenCalled();
  });
});

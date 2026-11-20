import { workspacePage } from '../../../../../testing/workspace-page.stub';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { ToastService } from '@core/notifications/toast.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NoWorkspaceComponent } from './no-workspace.component';

describe('NoWorkspaceComponent', () => {
  let fixture: ComponentFixture<NoWorkspaceComponent>;
  let list: () => Observable<ReturnType<typeof workspacePage>>;
  let logout: () => Observable<void | undefined>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(async () => {
    list = () => of(workspacePage([]));
    logout = () => of(undefined);
    toast.info.mockClear();
    toast.error.mockClear();

    await TestBed.configureTestingModule({
      imports: [NoWorkspaceComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WorkspacesApiService, useValue: { list: () => list() } },
        { provide: AuthService, useValue: { logout: () => logout() } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NoWorkspaceComponent);
    fixture.detectChanges();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function checkAgain(): HTMLButtonElement {
    return host().querySelector<HTMLButtonElement>('app-empty-state button')!;
  }

  it('keeps the copy honest about what the endpoint can and cannot show', () => {
    const empty = host().querySelector('app-empty-state')!;
    expect(empty.textContent).toContain('auth.noWorkspace.heading');
    expect(empty.textContent).toContain('auth.noWorkspace.body');
    expect(checkAgain().textContent).toContain('auth.noWorkspace.checkAgain');
  });

  it('shows a skeleton, not a spinner, while re-checking', () => {
    list = () => new Subject<ReturnType<typeof workspacePage>>().asObservable();

    checkAgain().click();
    fixture.detectChanges();

    expect(host().querySelector('app-loading-block')).not.toBeNull();
    expect(host().querySelector('mat-spinner')).toBeNull();
  });

  it('says so, without inventing a pending application, when still nothing is approved', () => {
    checkAgain().click();
    fixture.detectChanges();

    expect(toast.info).toHaveBeenCalledWith('auth.noWorkspace.stillNone');
    expect(host().querySelector('app-empty-state')).not.toBeNull();
  });

  it('moves on as soon as an approval exists', () => {
    list = () => of(workspacePage([{ tenantId: 7, name: 'Souq One', logoUrl: null }]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    checkAgain().click();

    // A single approved marketplace selects itself inside the store.
    expect(TestBed.inject(WorkspaceStore).activeTenantId()).toBe(7);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('routes to the picker when more than one approval came back', () => {
    list = () =>
      of(workspacePage([
        { tenantId: 7, name: 'Souq One', logoUrl: null },
        { tenantId: 8, name: 'Souq Two', logoUrl: null },
      ]));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    checkAgain().click();

    expect(navigate).toHaveBeenCalledWith('/auth/select-workspace');
  });

  it('reports a failed check instead of failing silently', () => {
    list = () => throwError(() => ({ statusCode: 500, message: '' }));

    checkAgain().click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith('auth.noWorkspace.checkFailed');
    expect(fixture.componentInstance.checking()).toBe(false);
  });

  it('disables sign-out while the revoke is in flight', () => {
    const pending = new Subject<void>();
    logout = () => pending.asObservable();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const signOut = host().querySelector<HTMLButtonElement>(
      '[data-testid="no-workspace-sign-out"]',
    )!;
    signOut.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.signingOut()).toBe(true);
    expect(signOut.disabled).toBe(true);

    pending.next();
    pending.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.signingOut()).toBe(false);
  });

  it('still leaves the login screen reachable when the revoke itself fails', () => {
    logout = () => throwError(() => new Error('offline'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    host().querySelector<HTMLButtonElement>('[data-testid="no-workspace-sign-out"]')!.click();

    expect(navigate).toHaveBeenCalledWith(['/auth/login']);
  });
});

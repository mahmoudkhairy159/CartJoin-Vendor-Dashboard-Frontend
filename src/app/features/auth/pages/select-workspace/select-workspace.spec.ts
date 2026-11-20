import { workspacePage } from '../../../../../testing/workspace-page.stub';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SelectWorkspaceComponent } from './select-workspace.component';

const WORKSPACES: readonly Workspace[] = [
  { tenantId: 1, name: 'Souq One', code: 'SOUQ1', logoUrl: null },
  { tenantId: 2, name: 'Marketplace Two', logoUrl: 'https://cdn.example/logo.png' },
];

describe('SelectWorkspaceComponent', () => {
  let fixture: ComponentFixture<SelectWorkspaceComponent>;
  let list: () => Observable<ReturnType<typeof workspacePage>>;
  let logout: () => Observable<void | undefined>;

  beforeEach(async () => {
    list = () => of(workspacePage([]));
    logout = () => of(undefined);

    await TestBed.configureTestingModule({
      imports: [SelectWorkspaceComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WorkspacesApiService, useValue: { list: () => list() } },
        { provide: AuthService, useValue: { logout: () => logout() } },
      ],
    }).compileComponents();
  });

  function render(workspaces: readonly Workspace[] = []): void {
    TestBed.inject(WorkspaceStore).setWorkspaces(workspaces);
    fixture = TestBed.createComponent(SelectWorkspaceComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the skeleton, not a spinner, while the list is being fetched', () => {
    // A direct hit on this URL after the boot fetch failed: the store is
    // empty, so the screen fetches for itself.
    list = () => new Subject<ReturnType<typeof workspacePage>>().asObservable();
    render([]);

    expect(host().querySelector('app-loading-block')).not.toBeNull();
    expect(host().querySelector('app-loading-block [role="status"]')?.textContent).toContain(
      'auth.selectWorkspace.loading',
    );
    expect(host().querySelector('mat-spinner')).toBeNull();
    expect(host().querySelector('app-empty-state')).toBeNull();
  });

  it('renders a meaningful empty state with a retry instead of a blank card', () => {
    render([]);

    const empty = host().querySelector('app-empty-state');
    expect(empty).not.toBeNull();
    expect(empty!.textContent).toContain('auth.selectWorkspace.emptyTitle');
    expect(empty!.textContent).toContain('auth.selectWorkspace.emptyBody');
    expect(host().querySelector('[data-testid="workspace-list"]')).toBeNull();
  });

  it('surfaces a failed fetch as a retryable error state', () => {
    list = () => throwError(() => ({ statusCode: 500, message: '' }));
    render([]);

    expect(host().querySelector('app-error-state')).not.toBeNull();
    expect(fixture.componentInstance.errorMessage()).toBe('auth.selectWorkspace.errorBody');
  });

  it('renders one accessible, touch-sized row per workspace', () => {
    render(WORKSPACES);

    const rows = host().querySelectorAll<HTMLButtonElement>('.workspace-option');
    expect(rows.length).toBe(2);
    expect(rows[0]!.getAttribute('aria-label')).toBe('auth.selectWorkspace.chooseAria');
    // The logo-less row still reserves the media slot, so rows stay aligned,
    // and the slot precedes the name in the DOM (inline-start in LTR and RTL).
    expect(rows[0]!.querySelector('.app-media-cell__media')?.textContent?.trim()).toBe('SO');
    expect(rows[1]!.querySelector('.app-media-cell__media img')).not.toBeNull();
    const cell = rows[0]!.querySelector('.app-media-cell')!;
    expect(cell.firstElementChild?.classList).toContain('app-media-cell__media');
    expect(cell.querySelector('[dir="auto"]')).toBeNull();
    expect(rows[0]!.querySelector('.app-media-cell__subtitle')?.textContent?.trim()).toBe('SOUQ1');
    expect(host().querySelector('[style]')).toBeNull();
  });

  it('falls back to initials when a logo fails to load', () => {
    render(WORKSPACES);

    const image = host().querySelector<HTMLImageElement>('.app-media-cell__media img')!;
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    const slots = host().querySelectorAll('.app-media-cell__media');
    expect(host().querySelectorAll('.app-media-cell__media img').length).toBe(0);
    expect(slots[1]!.textContent?.trim()).toBe('MT');
  });

  it('selects the chosen workspace in the store and enters the shell', () => {
    render(WORKSPACES);
    const store = TestBed.inject(WorkspaceStore);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    host().querySelector<HTMLButtonElement>('[data-testid="workspace-option-2"]')!.click();

    expect(store.activeTenantId()).toBe(2);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('disables sign-out while the revoke is in flight, so it cannot be double-submitted', () => {
    const pending = new Subject<void>();
    logout = () => pending.asObservable();
    render(WORKSPACES);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const signOut = host().querySelector<HTMLButtonElement>('[data-testid="workspace-sign-out"]')!;
    expect(signOut.disabled).toBe(false);

    signOut.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.signingOut()).toBe(true);
    expect(signOut.disabled).toBe(true);
    expect(signOut.textContent).toContain('auth.selectWorkspace.signingOut');

    pending.next();
    pending.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.signingOut()).toBe(false);
  });

  it('still leaves the login screen reachable when the revoke itself fails', () => {
    logout = () => throwError(() => new Error('offline'));
    render(WORKSPACES);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    host().querySelector<HTMLButtonElement>('[data-testid="workspace-sign-out"]')!.click();

    expect(fixture.componentInstance.signingOut()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/auth/login']);
  });
});

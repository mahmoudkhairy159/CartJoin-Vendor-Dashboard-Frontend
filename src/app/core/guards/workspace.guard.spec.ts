import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree } from '@angular/router';

import { workspaceGuard } from './workspace.guard';
import { WorkspaceStore } from '@core/auth/workspace.store';

describe('workspaceGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('admits the shell once a workspace is active', () => {
    TestBed.inject(WorkspaceStore).setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    expect(TestBed.runInInjectionContext(() => workspaceGuard({} as never, [], {} as never))).toBe(true);
  });

  it('redirects to the picker when several workspaces are approved and none is active', () => {
    TestBed.inject(WorkspaceStore).setWorkspaces([
      { tenantId: 7, name: 'Acme Marketplace' },
      { tenantId: 8, name: 'Bravo Marketplace' },
    ]);

    const result = TestBed.runInInjectionContext(() => workspaceGuard({} as never, [], {} as never));
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/auth/select-workspace');
  });

  it('redirects to the empty state when zero workspaces are approved', () => {
    TestBed.inject(WorkspaceStore).setWorkspaces([]);

    const result = TestBed.runInInjectionContext(() => workspaceGuard({} as never, [], {} as never));
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/auth/no-workspace');
  });
});

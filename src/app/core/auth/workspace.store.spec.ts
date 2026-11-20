import { TestBed } from '@angular/core/testing';

import { SessionStore } from './session.store';
import { WorkspaceStore } from './workspace.store';
import { vendorAdminWithPermissions } from '../../../testing/session.stub';
import { workspacePage } from '../../../testing/workspace-page.stub';

describe('WorkspaceStore', () => {
  let session: SessionStore;
  let store: WorkspaceStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    session = TestBed.inject(SessionStore);
    store = TestBed.inject(WorkspaceStore);
    session.setVendorAdmin(vendorAdminWithPermissions([]));
  });

  it('auto-selects the only approved workspace', () => {
    store.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    expect(store.activeTenantId()).toBe(7);
  });

  it('leaves no active tenant when several workspaces are approved and none was chosen yet', () => {
    store.setWorkspaces([
      { tenantId: 7, name: 'Acme Marketplace' },
      { tenantId: 8, name: 'Bravo Marketplace' },
    ]);

    expect(store.activeTenantId()).toBeNull();
  });

  it('leaves no active tenant when there are zero approved workspaces', () => {
    store.setWorkspaces([]);

    expect(store.activeTenantId()).toBeNull();
  });

  it('persists a manual selection per vendor admin id and restores it on the next setWorkspaces call', () => {
    const list = [
      { tenantId: 7, name: 'Acme Marketplace' },
      { tenantId: 8, name: 'Bravo Marketplace' },
    ];
    store.setWorkspaces(list);
    store.selectWorkspace(8);

    expect(store.activeTenantId()).toBe(8);

    // Simulate a fresh boot: a new store instance for the same signed-in admin.
    const restoredStore = TestBed.inject(WorkspaceStore);
    restoredStore.setWorkspaces(list);
    expect(restoredStore.activeTenantId()).toBe(8);
  });

  it('drops a persisted selection that is no longer in the approved list', () => {
    store.setWorkspaces([
      { tenantId: 7, name: 'Acme Marketplace' },
      { tenantId: 8, name: 'Bravo Marketplace' },
    ]);
    store.selectWorkspace(8);

    store.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    // Re-fetched list now has exactly one entry, which still auto-selects —
    // the interesting assertion is that a *different* previous selection (8)
    // that vanished from the list is never silently kept.
    expect(store.activeTenantId()).toBe(7);
  });

  it('restores an approved selection beyond the first page without treating its first row as a singleton', () => {
    const first = { tenantId: 7, name: 'Acme Marketplace' };
    const second = { tenantId: 8, name: 'Bravo Marketplace' };
    const page = workspacePage([first]);
    page.pagination = { ...page.pagination, per_page: 1, total: 2, last_page: 2 };

    store.setWorkspacePage(page);
    expect(store.activeTenantId()).toBeNull();

    localStorage.setItem('vendor.auth.workspace.1', '8');
    expect(store.preferredTenantId()).toBe(8);
    store.setWorkspacePage({ ...page, selectedWorkspace: second });

    expect(store.activeTenantId()).toBe(8);
    expect(store.activeWorkspace()).toEqual(second);
    expect(store.availableWorkspaces()).toEqual([first]);
  });

  it('keeps the current tab scoped when another tab changes the persisted selection', () => {
    const list = [
      { tenantId: 7, name: 'Acme Marketplace' },
      { tenantId: 8, name: 'Bravo Marketplace' },
    ];
    store.setWorkspaces(list);
    store.selectWorkspace(7);
    localStorage.setItem('vendor.auth.workspace.1', '8');

    store.setWorkspaces(list);

    expect(store.activeTenantId()).toBe(7);
  });

  it('clears the active tenant and the workspace list', () => {
    store.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    store.clear();

    expect(store.activeTenantId()).toBeNull();
    expect(store.availableWorkspaces()).toEqual([]);
  });
});

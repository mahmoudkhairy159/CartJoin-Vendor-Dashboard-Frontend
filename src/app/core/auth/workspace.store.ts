import { Injectable, computed, inject, signal } from '@angular/core';

import { SessionStore } from './session.store';

export interface Workspace {
  tenantId: number;
  name: string;
  code?: string;
  logoUrl?: string | null;
}

const WORKSPACE_STORAGE_PREFIX = 'vendor.auth.workspace.';

/**
 * Which tenant marketplace the signed-in vendor admin is currently operating
 * on, and which ones they are approved to switch to.
 *
 * A vendor can be approved on more than one tenant marketplace (see the Phase
 * 1 plan §2.1), so — unlike the tenant dashboard, which has a single
 * build-time `environment.tenantId` — the active tenant here is a per-session,
 * runtime choice populated from `GET /vendor/tenant-workspaces` after
 * `AuthService.getInfo()` succeeds.
 *
 * Persisted per vendor-admin id (not globally) so that switching accounts on
 * the same browser never leaks the previous account's workspace selection
 * into the new session — mirrors `TokenStorage`'s localStorage pattern.
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceStore {
  private readonly session = inject(SessionStore);

  private readonly activeTenantIdSignal = signal<number | null>(null);
  private readonly workspacesSignal = signal<ReadonlyArray<Workspace>>([]);

  readonly activeTenantId = this.activeTenantIdSignal.asReadonly();
  readonly availableWorkspaces = this.workspacesSignal.asReadonly();
  readonly hasWorkspace = computed(() => this.activeTenantIdSignal() !== null);
  readonly activeWorkspace = computed(() => {
    const id = this.activeTenantIdSignal();
    return id === null ? null : (this.workspacesSignal().find((w) => w.tenantId === id) ?? null);
  });

  /**
   * Populates the available workspace list and applies the auto-select rule:
   * exactly one workspace selects itself, more than one (or zero) leaves
   * `activeTenantId` null so the app can route to the picker / empty state,
   * unless a previously persisted selection is still present in the list.
   */
  setWorkspaces(list: ReadonlyArray<Workspace>): void {
    this.workspacesSignal.set(list);

    const selected = this.activeTenantIdSignal() ?? this.readPersisted();
    if (selected !== null && list.some((w) => w.tenantId === selected)) {
      this.activeTenantIdSignal.set(selected);
      return;
    }

    const only = list.length === 1 ? list[0] : undefined;
    if (only) {
      this.selectWorkspace(only.tenantId);
      return;
    }

    this.activeTenantIdSignal.set(null);
    this.clearPersisted();
  }

  selectWorkspace(tenantId: number): void {
    if (!this.workspacesSignal().some((w) => w.tenantId === tenantId)) {
      return;
    }

    this.activeTenantIdSignal.set(tenantId);
    this.writePersisted(tenantId);
  }

  clear(): void {
    this.activeTenantIdSignal.set(null);
    this.workspacesSignal.set([]);
  }

  private storageKey(): string | null {
    const vendorAdminId = this.session.vendorAdmin()?.id;
    return vendorAdminId === undefined ? null : `${WORKSPACE_STORAGE_PREFIX}${vendorAdminId}`;
  }

  private readPersisted(): number | null {
    const key = this.storageKey();
    if (!key) {
      return null;
    }

    const raw = this.storage?.getItem(key);
    if (!raw) {
      return null;
    }

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private writePersisted(tenantId: number): void {
    const key = this.storageKey();
    if (!key) {
      return;
    }
    this.storage?.setItem(key, String(tenantId));
  }

  private clearPersisted(): void {
    const key = this.storageKey();
    if (!key) {
      return;
    }
    this.storage?.removeItem(key);
  }

  private get storage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
  }
}

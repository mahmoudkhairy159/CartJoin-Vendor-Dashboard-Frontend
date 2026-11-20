import { Workspace, WorkspacePage } from '@core/auth/workspace.store';

export function workspacePage(items: Workspace[] = []): WorkspacePage {
  return {
    items,
    selectedWorkspace: null,
    pagination: {
      total: items.length,
      per_page: 20,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

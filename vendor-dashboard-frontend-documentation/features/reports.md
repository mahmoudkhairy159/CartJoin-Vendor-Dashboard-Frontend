# Reports — vendor snapshot reads + queued private JSON exports

Ten fixed report types under `/reports/:type`. Reads are synchronous snapshots (never 404 — an
unavailable report says so in-band with `available: false`); exports are queued jobs with a UUID
and a 24-hour artifact life. Verified against `Modules/Reports/routes/vendor-api.php` and the
reviewed private-export contract (2026-11-19).

## Wire contract (`vendor-api` guard)

| Verb | Path                                             | Permission                    | Notes                                  |
| ---- | ------------------------------------------------ | ----------------------------- | -------------------------------------- |
| GET  | `/api/vendor/v1/reports/{type}`                  | `reports.show`                | Synchronous snapshot read              |
| POST | `/api/vendor/v1/reports/{type}/export`           | `reports.export`              | Queues a job, returns `{job_id}`       |
| GET  | `/api/vendor/v1/reports/exports/{jobId}`         | Current export access checked by service | Status (lowercase vocabulary) |
| GET  | `/api/vendor/v1/reports/exports/{jobId}/download` | `reports.export`            | Streams the private JSON artifact      |

- **Scope is resolved server-side.** The active workspace rides along **only** via the existing
  `tenant-identity.interceptor` (`X-Tenant-ID` on every non-auth request, including blob
  downloads). No report request adds a tenant query parameter, and no other file may name the
  header.
- **Enqueue** freezes `(type, tenantId, vendorId, granularity, from, to, actor, expiry)` in a
  durable row. Status and download re-check **job + actor + workspace**, current export
  permission, stored-scope availability and expiry. The status route has no permission
  middleware; the service still rejects an operator whose export access was revoked.
- **Status payload** is lowercase `queued | processing | ready | failed`. `ready` adds
  `expires_at`; `failed` may add a server `reason` (`definition_changed`, `access_revoked`).
  There is **no `download_url`** — the payload never names a URL of any kind.
- **Download** is the fixed authenticated path composed from the job id. The artifact is a
  private `Cache-Control: private, no-store` JSON attachment. Wrong actor / other workspace /
  expired / unresolved stored scope → **404**; missing permission → **403**; unauthenticated →
  **401**. The same shared route serves cohort exports through their dedicated contract first —
  shared URL, compatible by design.

## Client behaviour (`report-view`)

- Polls with **flattened, non-overlapping** status requests (`exhaustMap`), each request bounded
  by a 15-second timeout and the whole poll by an absolute 120-second deadline; the single outer
  subscription owns the active request.
- The enqueue POST, the active status request and the in-flight download are all **owned and
  cancelled** by `resetExport()`, which runs on type change, period/date change, and the
  workspace signal.
- **The workspace is a signal, not only a route.** `effect(activeTenantId)` resets the export UI
  and re-reads the snapshot, so an artifact queued under workspace A is never offered while
  operating workspace B — even if the component survives the header's switch flow.
- The finished artifact is saved under a client-composed filename via the shared
  `downloadBlob` helper. No anchor is ever rendered for a payload URL, because none exists.
- Failure copy maps the server `reason` through `reports.export.reason.*` (EN/AR parity via the
  fragment merge), falling back to the generic failure line.

## Job registry (`core/api/job-registry.service.ts`)

- Every entry is **tagged** with the workspace active when first recorded; an effect drops rows
  from any other workspace the moment the active workspace changes.
- Workspace-evicted job ids are kept in a bounded in-memory guard (up to 1,000 ids, then reset),
  preventing late callbacks for retained ids from recreating those rows in another workspace.
  A genuinely new export (fresh server UUID) records normally. The backend independently
  enforces the actor, workspace and expiry checks on every status/download request.
- No backend jobs-list endpoint exists; the registry stays in-memory and session-scoped.

## Ordinary CRUD exports

The generic `ExportButtonComponent` / `ExportJobService` §6.5-A lifecycle (`QUEUED → … →
COMPLETED`, dedicated `…/export/{job}/status` + `…/export/{job}/download` routes) is untouched
and keeps its own contracts.

## Verification

Focused gates (2026-11-19): `tsc -p tsconfig.{app,spec}.json --noEmit` clean; `ng test
--include` over report view/service, root `report-workspace-enqueue-cancellation.spec.ts`,
job registry (workspace tagging/eviction), cohort API, async export button, tenant-identity
interceptor and workspace store specs — green apart from one pre-existing Arabic-copy
assertion invalidated by a concurrent catalogue copy change (unowned).

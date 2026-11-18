# Marketplace operations

Route: `/marketplace-operations`. Guard: vendor-api, with the approved workspace selected through the existing workspace store/interceptor. Backend contract: `CartJoin-Backend/Modules/MarketplaceOps/` at4411943f. Components never choose a tenant/vendor in a request body or manually add a workspace header.

The page reuses the existing Tagus-derived portal cards, fields, tables, action rows, entity links, theme tokens and local date/time formatting. Its layout follows the tenant operations port using the vendor portal's own shared components and generated enum subset. Existing read-only commercial Workspace Terms remain separate: service-policy acceptance never edits commission or payout terms.

## Vendor workflow

1. Open Store service policies and read the current English/Arabic version. Reading alone does not accept it. An authorized user checks the explicit read acknowledgement and accepts the displayed version. The request carries only its identifier and digest; the receipt records the exact version/time for this store. Refreshing after acceptance rechecks the latest policy rather than claiming an older receipt accepts a newer version.
2. Read a service case and its recorded history. Internal staff identifiers and assignments are not present in vendor resources. Related order/document destinations retain their own permissions.
3. Choose Reply explicitly and explain the evidence. A response moves the case to Response received; it does not resolve the case, suspend a vendor or move money.
4. When the server reports an unappealed warning, choose Appeal a warning. One appeal is available per warning, including after resolution. A dismissed warning is already overturned. After submitting the appeal, the same warning is not offered again.
5. Follow personal work queues: recorded dispatch delays, expiring or missing required evidence, participation, offers awaiting review, returns and payout exceptions. Under-review offers are not represented as rejected offers. Queue metadata excludes document files, buyer profiles and payout destinations. Amounts remain decimal strings paired with their currency.

## Permissions and state

View requires `vendor.marketplace-operations.show`; acceptance requires `vendor.marketplace-policies.accept`; responses/appeals require `vendor.marketplace-cases.respond`. The backend independently checks each request, vendor identity and approved store workspace. Suspended/unapproved workspaces remain unavailable; this screen does not bypass the servicing boundary.

The existing unsaved-changes guard protects replies when leaving or switching workspaces. Refreshing the selected case preserves the explanation and clears the intent choice so current evidence must be reconsidered. Choosing another case is disabled until the draft is sent or explicitly discarded. In-flight requests are cancelled with component destruction on a workspace change. A repeated identical command retains its UUID after network failure; changed content gets a new identifier. Older case/queue/policy responses cannot replace newer state. Case history is bounded with an earlier-event cursor; queue and case paging remain on the server.

## Verification

Twenty-four focused operations, navigation, workspace-guard and translation tests passed. Production/development builds and generated-enum drift checks passed. Browser verification used explicitly synthetic local records: accepted policy version1, sent an Arabic reply, preserved that draft when navigation was cancelled, read a tenant warning/resolution and sent its single permitted appeal. The resulting history and reply-only state were verified. English/Arabic policy, reply, appeal, history and evidence screenshots were captured. Arabic390px mobile had no horizontal overflow; dark/light rendering and console errors were checked (none). No real agreement, financial action, customer order transition or approval change was performed.

Admin oversight UI and client-guide videos remain ongoing work. Publication rejection/eligibility, carrier-to-order integration and later consent/discovery roadmap phases are not delivered by this page.

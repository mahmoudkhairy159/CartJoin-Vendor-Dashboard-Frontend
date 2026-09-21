# Relationship navigation

Every reference to another entity should be a real, clickable link to that entity's page —
not dead text and not a bare numeric ID. This doc records what is linked, what deliberately
is not, and what the backend blocks.

## How a link is made

`app-entity-link` (`shared/components/entity-link/`) projects its content and wraps it in a
`routerLink` **only** when the viewer holds the destination's permission. Otherwise it
renders the content as plain text. So a link never 403s on click and never dead-ends.

Destinations live in one map, `shared/utils/entity-destinations.ts`. The `satisfies` clause
type-checks each `permission` against the generated key union, so a typo or a key the vendor
guard does not own fails to compile.

In list/table columns, declare a `reference` on the column instead of hand-writing a link:

```ts
{ key: 'role', header: …, cell: (row) => row.role?.name ?? dash,
  reference: (row) => ({ type: 'vendorRole' as const, id: row.role_id }) }
```

`DataTableComponent.rowCommands()` derives whole-row navigation from a column whose
reference is a **self**-reference (`reference.id === row.id`). A *foreign* reference — a
staff row's role column — is never picked up for row navigation, so adding one is safe: the
row still opens the staff member while the cell opens the role.

Prefer the unconditional foreign key (`role_id`) over the `whenLoaded` relation
(`role.name`) as the link target, so the link survives a payload that omits the relation.

## Registered destinations

| Kind | Route | Permission |
|---|---|---|
| `product` | `/products/:id` | `vendor.products.show` |
| `order` | `/orders/:id` | `orders.show` |
| `shipment` | `/shipping/:id` | `vendor.shipments.show` |
| `vendorStaff` | `/vendor-staff/:id` | `vendor-staff.show` |
| `vendorRole` | `/vendor-roles/:id` | `vendor-roles.show` |
| `payout` | `/payouts/:id` | `payouts.show` |
| `settlement` | `/settlements/:id` | `settlements.show` |
| `commission` | `/commissions/:id` | `commission.show` |
| `refund` | `/refunds/:id` | `refunds.show` |
| `return` | `/returns/:id` | `returns.show` |
| `review` | `/reviews/:id` | `reviews.show` |
| `question` | `/questions/:id` | `reviews.show` |

Each route and each key was verified against `app.routes.ts`, the feature's `.routes.ts`
and `permission-keys.ts` before registration.

`auditEntityType()` maps the polymorphic actor string `vendor_admin → vendorStaff` as a
closed allow-list; an unrecognised morph value resolves to `null` and renders as text.

## Deliberately NOT linkable

A vendor sees a narrower slice of the marketplace than an admin. These are correct as plain
text — linking them would offer a route that does not exist on this guard:

- **`invoice`** — `Modules/Invoice/routes/vendor-api.php` exposes `GET /invoices` only. No
  show route exists, and `invoices.routes.ts` declares no `:id`.
- **`tax`** and **`notification`** — real routes (`/taxes/:id`,
  `/notifications/inbox/:id`) but **no permission key on this guard**: `Modules/Tax` ships
  no `config/vendor_acl.php`, and notifications are actor-scoped. `ENTITY_DESTINATIONS`
  requires a `permission`, so neither can be registered without weakening the type.
  Separately, a product's `tax_class_id` is a *tax class*, not a `Tax` rate row — linking it
  to `/taxes/:id` would be wrong regardless.
- **brand, category** on product screens — no `/brands` or `/categories` route exists for
  vendors; only reference lookups for dropdowns.
- **payment** on refunds, **shipping method** on shipments, **FAQ category** on FAQs,
  **currency** on workspace terms — no corresponding vendor feature or route.
- **customer / actor references** on reviews, returns and orders — the vendor guard has no
  destination for buyers or platform staff.

## Linked in this pass

- **Order items → product** (`order-detail.component.html`). The item *name* is a snapshot
  taken at checkout and is rendered verbatim — it is never replaced with the current catalog
  title. Only navigation goes to the catalog, which is why the pre-existing comment
  objecting to linking is satisfied rather than overridden.
- **Staff → role**, in both the detail fact and the list column, keyed off `role_id`.
- **Settlement lines → source** (`commission` / `carry_forward`); `adjustment` stays plain
  text because no adjustment detail route exists.

## Backend gaps blocking further links

All additive read-path changes. Verified in the named file; none proposed as a migration.

| Gap | Verified in | Unblocks |
|---|---|---|
| Refund / return / commission lines carry `order_item_id` but no `product_id` / `product_name`, so every line reads `#4711`. The snapshot columns already exist on `order_items` — the Order resource emits exactly these two | `Vendor/Refund/RefundResource.php:42-47`; `Vendor/OrderReturn/ReturnRequestResource.php:35-49`; `Vendor/Commission/OrderItemCommissionResource.php:18-37` | product links on three detail tables |
| Inventory balance rows carry `variant_id` only — no `product_id`, no name, and the controller eager-loads nothing. A link is impossible, not merely unlabelled | `Vendor/InventoryBalance/InventoryBalanceResource.php`; `Vendor/InventoryBalanceController.php:26-45` | the only grid where the primary entity is unidentifiable |
| `order_id` is present on refunds/returns/commissions but `order_number` is not, and reviews carry `product_id` with no product name — so links that already ship read `#123` forever. Precedent for the fix is in-repo: `Vendor/Shipment/ShipmentResource.php:29-36` embeds `order {id, order_number}` | resources above | upgrades every existing link to a readable label |
| Commission adjustments serialize `order_item_id` only; the frontend model optimistically declares `order_id`/`refund_id`, which never arrive on this guard | `Vendor/CommissionAdjustment/CommissionAdjustmentResource.php:13-23` | an order column on the adjustments table |
| Vendor invoices carry no `order_id` | `Vendor/Invoice/BaseInvoiceResource.php:21-43` | order reference in the invoice dialog |

Out of scope: vendor documents have no uploader **at the schema level** (the table has no
`uploaded_by_*` columns), so linking one would require a migration.

## Structural limitation

There are effectively no related-list tabs on the vendor side. `RelatedListComponent`,
`RelatedIdsTableComponent` and `RELATED_LIST_SCOPE` all exist, but only one pair of files
uses the scope. Admin's registry (Product→orders/inventory/reviews,
Order→shipments/refunds/returns/commissions…) **cannot be ported today**: the only
relationship filter key that exists anywhere in the vendor feature set is
`orderItemCommissionId`. Orders, refunds, returns, reviews and shipments expose
`status`/`dateRange`/`rating` only — no `orderId`, no `productId`. Those tabs need vendor-side
filter whitelist additions in the backend first.

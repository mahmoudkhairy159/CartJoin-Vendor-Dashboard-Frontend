# AGENTS.md

This Angular dashboard uses the `vendor-api` guard at `/api/vendor/v1`.
Read `README.md` and `CODING-STANDARDS.md` for the dashboard conventions.

- Verify API changes against the relevant module and `routes/vendor-api.php`
  in `../CartJoin-Backend`. Check the form request, resource, filters and
  `config/vendor_acl.php` for contract details.
- Workspace requests use the selected tenant's `X-Tenant-ID` and the signed-in
  vendor identity. Keep account and workspace discovery accessible before
  workspace selection.
- Reuse the Tagus port, shared Angular components and feature API services.
  Keep English and Arabic translations, RTL and dark mode in sync.
- Use `bun run gen:types` for the enums listed in `scripts/vendor-enums.json`.
  It checks the hand-maintained permission catalogue against `vendor_acl.php`
  without overwriting it. Check `package.json` for lint, test and Playwright commands.

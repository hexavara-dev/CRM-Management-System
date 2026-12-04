# Project facilities contract migration

`20261203090000_split_project_facilities` is an expand migration. It creates
`project_facilities` and `product_facilities`, then copies the existing
`attributes.source = 'PROJECT'` data without deleting it. The duplicate legacy
rows are intentional while a rolling deployment may still contain an older app.
Legacy facility codes use the reserved `facility_` prefix; the new specification
queries exclude that prefix until the contract phase removes the old rows.

Run the following contract phase only after every application instance runs the
release that reads the new tables, backups have been verified, and the checks
below have been recorded in the deployment runbook:

1. Compare the count and IDs of legacy `PROJECT` attributes with
   `project_facilities` per company.
2. Compare selected root-level legacy `product_attributes` rows (`value > 0`)
   with `product_facilities` per company and product.
3. Schedule a maintenance window or confirm no older application binaries can
   be started, then remove legacy facility pivot rows and legacy `PROJECT`
   attributes in one transaction.
4. Create and deploy a new Prisma migration that drops `attributes.source` and
   the obsolete database enum/type when it exists.

Do not place those destructive statements in the expand migration. This keeps
the application reversible during the initial production rollout and preserves
existing facility IDs for frontend and API clients.

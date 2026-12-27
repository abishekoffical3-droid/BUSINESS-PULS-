# Business Plus — Full Platform Delivery Plan

## Product target

Build Business Plus as a multi-company SaaS workspace. Each company must have isolated data, its own members/roles, configurable currency and business settings, and a responsive web + Android experience.

## Delivery rules

- Work on `upgrade/business-plus-full-platform`; keep `main` unchanged until reviewed.
- Every module must have real persistence, tenant-scoped RLS, validation, loading/error/empty states, and tests. A navigation item or mock screen does not count as complete.
- Prefer additive migrations. Never expose service-role credentials or WhatsApp access tokens to the browser.
- Verify each database migration on a disposable development database before production rollout.
- Keep WhatsApp callback URLs unchanged until the Meta App Dashboard allowlist and webhook configuration are deliberately updated together.

## Existing baseline (verified from repository and connected Supabase project)

- React + TypeScript + Vite frontend and Capacitor Android wrapper.
- Supabase Auth, Postgres, RLS and five deployed Edge Functions.
- Company workspace creation and membership model.
- WhatsApp Embedded Signup / webhook / inbox implementation exists, but real Meta onboarding and messaging still require authorized Meta credentials and an end-to-end test.
- Current app UI has Overview, Integrations and WhatsApp Inbox only.
- Existing live Supabase project reference: `idkshrqyrxgtyysivnxl`.
- Existing Meta callback/webhook URLs in `WHATSAPP_SETUP.md` point to a different project reference. The setup guide explicitly says they are fixed and must not be changed without updating Meta allowlists. Treat this as a deployment dependency, not an automatic code-only URL replacement.

## Phase 1 — ERP data foundation (started)

The additive migration `20261228010000_business_plus_erp_core.sql` introduces tenant-scoped tables for:
- Customers and suppliers
- Products, warehouses and stock movements
- Sales, sale line items and payments
- Purchase orders and receiving lines
- Expenses
- Employees, attendance and leave requests
- Payroll runs and payroll items

Acceptance criteria:
- Migration applies cleanly on a disposable database.
- Every table has RLS enabled and company membership policies.
- Cross-company foreign-key references are rejected.
- Indexes support common company/date/product lookups.
- No existing WhatsApp tables or data are changed.

## Phase 2 — Application shell and access control

- Extract the current single-file app into route/page and shared component modules.
- Add workspace settings, member invitations, role management and audit history.
- Enforce owner/admin/member permissions in database policies and server-side actions, not only by hiding buttons.
- Add company profile, logo, address, tax settings, timezone and currency settings.

## Phase 3 — CRM and catalog

- Customer and supplier create/read/update/archive flows.
- Product catalog with SKU/barcode, categories, units, prices and tax rates.
- Search, filtering, pagination, CSV import/export and validation.

## Phase 4 — Inventory and purchasing

- Warehouse management and stock ledger.
- Purchase orders, receiving, supplier balances and stock adjustments.
- Stock-on-hand derived from immutable stock movements; prevent negative stock unless company policy explicitly permits it.
- Transfers and low-stock alerts.

## Phase 5 — POS, sales and finance

- POS cart, customer lookup, discounts, tax calculation and receipts.
- Sales lifecycle, refunds/void controls, payment records and daily closing.
- Expense management, cash/bank ledger and finance reports.
- Never treat a UI payment status as proof of a real payment-provider settlement.

## Phase 6 — HRM and payroll

- Employee profiles, departments and roles.
- Attendance, leave requests and approvals.
- Payroll calculation preview, approvals and payslip generation.
- Country-specific tax/statutory rules must be configured and reviewed before being used for real payroll.

## Phase 7 — Integrations and automation

- Complete Meta Embedded Signup, inbound webhook, outbound messages, delivery statuses and disconnect/revocation.
- Add email notifications and optional accounting/payment integrations only after provider credentials and test accounts are supplied.
- Add background jobs with retry/idempotency and observable failure states.

## Phase 8 — Android and release

- Responsive mobile workflows and offline-safe read states where appropriate.
- Release signing using a persistent keystore held only in GitHub Actions secrets.
- Versioned signed release APK/AAB, install/upgrade testing and release notes.
- Debug APKs are test artifacts, not production releases.

## Phase 9 — Quality and launch gate

- Unit tests for calculations and validation.
- RLS isolation tests using at least two separate company users.
- Integration tests for sales, stock, purchasing, attendance and payroll.
- Meta sandbox end-to-end tests.
- Dependency/security checks, backup/restore drill, monitoring and error reporting.
- Production launch only after all critical acceptance criteria pass.

## External inputs that cannot be fabricated

The project can be developed without these, but production integration cannot be honestly marked complete until the authorized owner supplies/configures:
- Meta App ID, App Secret, Embedded Signup Configuration ID, webhook verify token and approved Meta Business/App Review access.
- Production domain and matching Meta redirect/webhook allowlists.
- Email/payment provider accounts and credentials, if those integrations are selected.
- Android release keystore and passwords (store only as protected GitHub secrets).
- Legal payroll/tax rules for each country where the product will be used.

# Hisaab Hub — Multi-Tenant B2B SaaS Frontend Guidelines

You are building the React + TypeScript + Vite + Tailwind CSS frontend for **Hisaab Hub**, a multi-tenant B2B inventory, billing, and accounting SaaS ERP used by non-technical business owners and warehouse/billing staff in India.

## 1. Visual Aesthetic & Theme Palette (Strict)
- **Design Tone:** Clean, calm, high-clarity B2B SaaS inspired by Zoho Books and Linear.
- **Light Mode:** Canvas `bg-slate-50`, cards/sidebar/topbar `bg-white`, borders `border-slate-200`, primary text `text-slate-900`, secondary text `text-slate-500`, primary CTA `bg-slate-900 text-white hover:bg-slate-800`.
- **Dark Mode (Matte Carbon-Charcoal — NOT pitch black):**
  - Canvas: `dark:bg-[#191B1F]`
  - Cards, Sidebar, Topbar: `dark:bg-[#22252A]`
  - Inputs, Elevated Surfaces, Hover/Active Rows: `dark:bg-[#2A2E35]`
  - Borders & Dividers: `dark:border-[#343942]`
  - Primary Text: `dark:text-[#E5E7EB]`
  - Secondary Text: `dark:text-[#9CA3AF]`
  - Primary CTA Button: `dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB]`
  - Active Sidebar Item: `dark:bg-[#2A2E35] dark:text-[#F3F4F6]` with left accent bar
- **Semantic Status Colors Only:**
  - `DRAFT` / `PENDING`: Slate (`bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300`)
  - `CONFIRMED` / `PAID` / `IN_STOCK` / `DELIVERED`: Emerald (`bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300`)
  - `PARTIAL` / `SHIPPED` / `LOW_STOCK` / Warnings: Amber (`bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300`)
  - `CANCELLED` / `OVERDUE` / `DAMAGED` / Errors: Rose (`bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300`)
- **FORBIDDEN:** No purple gradients, glassmorphism, heavy drop shadows, neon colors, decorative animations, or cluttered dashboards.
- **Typography & Numbers:** Apply `tabular-nums` to all currency amounts, quantities, invoice numbers, and numeric table columns. Right-align numeric/currency columns.

## 2. Branding (Neutral Platform vs. Tenant)
- **Unauthenticated (`/login`):** Always display neutral platform branding (**Hisaab Hub**). Never hardcode a specific tenant name like "Khizar Fittings".
- **Authenticated Tenant (`company !== null`):** Display `user.company.name` and optional `user.company.logo` in the Sidebar/Topbar. When `logo` is `null`, fall back cleanly to company initials or a minimal icon.
- **Platform Admin (`is_superuser === true && company === null`):** Display **Hisaab Hub Platform** branding.

## 3. Indian Locale & Formatting Rules
- **Currency:** Format with `formatINR(amount)` (`en-IN`, `₹`). Guard against `undefined` / `null` so masked fields NEVER render `₹NaN` or `undefined`.
- **Dates:** API payloads and query params strictly use `YYYY-MM-DD` (`Asia/Kolkata`). Display cleanly in UI (e.g., `23 Dec 2026`).
- **Plain Language:** Use business terms ("Customer", "Vendor", "Receive Payment", "Record Expense") in daily workflows.

## 4. API & Authentication Contract
- **Base URL:** `import.meta.env.VITE_API_BASE_URL` (default `http://127.0.0.1:8000`).
- **Response Unwrapping:** All successful backend responses are wrapped in `{ "success": true, "data": ... }`. Always unwrap via `unwrapData<T>(res)` in `src/lib/api.ts`.
- **Auth & 401 Guard:** JWT Bearer token (`Authorization: Bearer <access>`). The Axios request interceptor must NEVER attach `Authorization` to `/api/auth/login/` or `/api/auth/refresh/`. The 401 response interceptor must skip refresh for `/api/auth/login/` and `/api/auth/refresh/`, and perform token refresh with a plain `axios.post()` call outside the intercepted instance.
- **Auth Access Errors:** Both `POST /api/auth/login/` and `POST /api/auth/refresh/` may return `403 COMPANY_INACTIVE` or `403 SUBSCRIPTION_EXPIRED`. When refresh returns either code, clear stored tokens, redirect to `/login`, and show the original server message on the login screen.
- **Error Envelope:** `{ "success": false, "error": { "code": string, "message": string, "details": unknown } }`.
- **Accounting dropdowns:** `GET /api/accounting/dropdowns/` is available only to a company `ADMIN` with the `ACCOUNTING` module enabled. Its unpaginated `data` contains `account_groups`, `ledgers`, `bank_and_cash_ledgers`, and `expense_ledgers`; cash/bank and expense choices are derived from the `AccountGroup` hierarchy. Never hardcode ledger IDs or assume `Ledger` has a database boolean for group classification.
- **Multi-Tenant Error Codes:** Handle explicitly in UI banners/screens/toasts:
  - `403`: `NO_COMPANY_ASSIGNED`, `COMPANY_INACTIVE`, `SUBSCRIPTION_EXPIRED`, `MODULE_DISABLED`, `MODULE_ACCESS_DENIED`, `TENANT_MISMATCH`, `PRIVILEGE_ESCALATION_BLOCKED`.
  - `400`: `ADMIN_ONLY_MODULE`, `LAST_ACTIVE_ADMIN`.
  - Cross-tenant lookups returning `404` are standard "Not found" errors. Cross-tenant foreign-key injection returning `400` is a validation error.
- **Binary Downloads:** PDF invoices (`/billing/sales-invoices/{id}/pdf/`) and Excel exports (`?export=xlsx`) use `responseType: 'blob'` and `downloadBlob()`.

## 5. Multi-Tenant 3-Tier Access Control & Module Gating
- **Tier 1 — Platform Admin (`is_superuser === true && company === null`):**
  - Access ONLY to `/platform/companies` (and platform management routes). Never call tenant endpoints (they return `403 NO_COMPANY_ASSIGNED`).
- **Tier 2 — Company `ADMIN` (`role === "ADMIN"` && `company !== null`):**
  - Full access within `user.company.enabled_modules`.
- **Tier 3 — Company `STAFF` (`role === "STAFF"` && `company !== null`):**
  - Access limited strictly to `user.allowed_modules` (effective intersection of `company.enabled_modules` and assigned user modules; never `ACCOUNTING` or `REPORTS`).
- **Central Module Config:** Drive sidebar navigation and route guards from a single central module-code registry (`INVENTORY`, `PARTIES`, `BILLING`, `SHIPPING`, `ACCOUNTING`, `REPORTS`) in `src/lib/modules.ts` so future modules (e.g., `OPERATIONS`) require only a config entry.
- **Strict UI Gating Rules:**
  - Never gate solely on `role === "ADMIN"`. Always check `is_superuser`, `hasModule(code)` (from `user.allowed_modules` / `company.enabled_modules`), and `isCompanyAdmin`.
  - Hard-hide for `STAFF`: Accounting, Financial Reports (`income-vs-expense`, `aging`, `balance-sheet`, `consolidated`, Excel exports), Users management, Invoice Settings edits, `/cancel/` actions, `opening-stock`, `mark-damaged`, and master-record delete buttons.
- **STAFF API Denials:** STAFF receives `403` for all `/api/accounting/*` endpoints (read and write; `Ledgers & Statements` is ADMIN-only), financial `/api/reports/*` endpoints (`income-vs-expense`, `aging`, `receivables-payables`, `balance-sheet`, `consolidated`, `export`), `/api/users/`, `/api/platform/companies/`, every `/cancel/` action, `opening-stock`, `mark-damaged`, InvoiceSettings writes, and master-record `DELETE` on `parties`, `products`, `warehouses`, and `tax-rates`.
- **User Module Assignment:** `POST /api/users/` defaults omitted STAFF `allowed_modules` to `["INVENTORY", "PARTIES", "SHIPPING"]`; rejects STAFF assignments containing `ACCOUNTING` or `REPORTS` with `400 ADMIN_ONLY_MODULE`; returns read-only `effective_modules`; and enforces `403 PRIVILEGE_ESCALATION_BLOCKED` and `400 LAST_ACTIVE_ADMIN`.
- **Dashboard Response (`GET /api/reports/dashboard/`):** The wrapped `data` contains operational fields for ADMIN and STAFF: `as_of` (`YYYY-MM-DD`), required numeric `total_in_stock_units`, optional duplicate numeric alias `in_stock_units_count`, `low_stock_count`, `pending_shipments_count`, `today_confirmed_invoices_count`, and `draft_invoices_count`. ADMIN-only fields are omitted for STAFF: optional `month_start` (`YYYY-MM-DD`), decimal-string monetary values `inventory_valuation`, `today_sales`, `month_sales`, `month_purchases`, `month_expenses`, `cash_balance`, `bank_balance`, `cash_and_bank_total`, `total_receivables`, and `total_payables`, plus numeric `overdue_invoices_count`. `month_sales` and `month_purchases` are GST-inclusive billed totals. Unwrap with `unwrapData<T>()`; keep the UI null-safe for role-omitted monetary values and never coerce absent values into ₹0 or ₹NaN.
- **Serializer-Level Financial Masking (STAFF):**
  - Backend omits sensitive monetary fields for `STAFF`. Check for `undefined` / `null` and hide those columns/cards cleanly:
    - `Product`: omits `default_purchase_price`
    - `StockUnit`: omits `cost_price`
    - `Party`: omits `current_balance` and `current_balance_type`
    - `GET /api/reports/dashboard/`: omits all monetary KPI keys (render operational KPIs only)

## 6. Domain-Specific UX Rules
- **Optional GST & Logo:** `company.logo` and `company.gstin` are optional. When `company.is_gst_registered === false`, subtly default line-item/invoice tax handling to `tax_type: "NONE"` while keeping it clean and uncluttered.
- **Invoice Settings:** Use `authorized_signatory_image` (NOT `authorized_signatory`) on `/api/settings/invoice/`. The `company` field is read-only.
- **Draft -> Confirm -> Cancel Lifecycle:** Edit/Delete only in `DRAFT`. On `CONFIRMED` Sales Invoices show Download PDF, Shipment (if `SHIPPING` module enabled), Record Payment (if `ACCOUNTING` enabled), and Cancel (`ADMIN` only, disabled if `paid_amount > 0`). Render `"Draft (Unassigned)"` when `invoice_no` is `null`.

- **Non-Blocking Credit Limit Warning:** If `POST /api/billing/sales-invoices/{id}/confirm/` returns a non-empty `warnings` array (e.g., customer credit limit exceeded), display a prominent amber warning banner/toast while treating the confirmation as successful.
- **Serialized Inventory:**
  - **Purchase Bill line items:** Provide a fast serial input (chip/tag input supporting pasted newline/comma-separated serials) with a live counter: `Entered: X / Qty: Y`. Disable or warn before confirm if `X !== Y`.
  - **Sales Invoice line items:** Provide a searchable multi-select of available `IN_STOCK` `StockUnit`s filtered by the selected `product` (and `warehouse`).
- **Warehouse Auto-Defaulting:** Fetch warehouses once and cache. If only 1 warehouse exists (`Main Warehouse`), auto-select it silently and hide/minimize the warehouse dropdown. Show the selector only if `warehouses.length > 1`.
- **Tax Calculation:** Unit prices are tax-exclusive. Auto-populate `tax_rate` from the selected product's `default_tax` while allowing per-line override. Support `INTRA_STATE` (CGST + SGST), `INTER_STATE` (IGST), and `NONE`. Compute live client-side previews for UX, while treating backend-calculated totals as the source of truth after save/confirm.

- **Negative `net_gst_payable` & GST Display:** In any report displaying `net_gst_payable` or `Duties & Taxes` ledgers (Balance Sheet, Consolidated Report, etc.), reuse `getNetGstPresentation()` from `src/lib/format.ts` and the `<NetGstRow />` component (`NetGstRow.tsx`) instead of rendering raw negative rupee amounts (e.g., `-₹90.00`). Negative `net_gst_payable` must display as `Net GST Credit (Receivable)` with `Math.abs()` and a `Less · Input Credit` badge explaining that excess Input GST credit reduces total liabilities; keep backend totals (`total_liabilities`, `total_liabilities_and_equity`) as the source of truth.

## 7. Code Conventions
- Use `@tanstack/react-query` for all server state and invalidate affected query keys after mutations (e.g., confirming a sales invoice invalidates `['sales-invoices']`, `['products']`, `['stock-units']`, `['dashboard']`).
- Use `react-hook-form` + `zod` for all forms.
- Keep components feature-scoped under `src/features/<domain>/` and reusable primitives under `src/components/ui/`.
- Do not install additional UI component libraries without explicit approval.
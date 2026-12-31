import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import type { ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { AppShell } from '../components/layout/AppShell'
import { LoginPage } from '../features/auth/LoginPage'
import { useAuth } from '../features/auth/AuthContext'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { PagePlaceholder } from '../features/dashboard/PagePlaceholder'
import { CompaniesPage } from '../features/platform/CompaniesPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { PartiesPage } from '../features/parties/PartiesPage'
import { ProductsPage } from '../features/inventory/products/ProductsPage'
import { StockUnitsPage } from '../features/inventory/stock-units/StockUnitsPage'
import { SalesInvoiceDetailPage } from '../features/billing/sales/SalesInvoiceDetailPage'
import { SalesInvoiceForm } from '../features/billing/sales/SalesInvoiceForm'
import { SalesInvoicesPage } from '../features/billing/sales/SalesInvoicesPage'
import { PurchaseBillsPage } from '../features/billing/purchases/PurchaseBillsPage'
import { PurchaseBillFormPage } from '../features/billing/purchases/PurchaseBillFormPage'
import { PurchaseBillDetailPage } from '../features/billing/purchases/PurchaseBillDetailPage'
import { ShipmentsPage } from '../features/shipping/ShipmentsPage'
import { LedgersPage } from '../features/accounting/ledgers/LedgersPage'
import { PaymentsPage } from '../features/accounting/payments/PaymentsPage'
import { ExpensesPage } from '../features/accounting/expenses/ExpensesPage'
import { ContraPage } from '../features/accounting/contra/ContraPage'
import { VouchersPage } from '../features/accounting/vouchers/VouchersPage'
import { hasModuleAccess, isCompanyAdmin } from '../lib/modules'
import type { ModuleCode } from '../types/api'

export function ProtectedRoute() {
  const { user, isAuthenticated, isLoading } = useAuth()
  const { pathname } = useLocation()
  if (isLoading) {
    return (
      <div
        aria-live="polite"
        className="flex min-h-screen items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]"
        role="status"
      >
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Loading your workspace…
      </div>
    )
  }
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />

  if (!hasValidAccountConfiguration(user)) {
    return <AccountConfigurationFallback />
  }

  const isPlatformAdmin = user.is_superuser && user.company === null
  if (isPlatformAdmin && pathname !== '/platform/companies') {
    return <Navigate to="/platform/companies" replace />
  }

  return <Outlet />
}

export function PlatformAdminRoute({ children }: { children?: ReactNode }) {
  const { user } = useAuth()
  if (!user || user.is_superuser !== true || user.company !== null) {
    return <Navigate to="/" replace />
  }
  return children ?? <Outlet />
}

function AccountConfigurationFallback() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-[#191B1F]">
      <section
        aria-labelledby="account-configuration-heading"
        className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 dark:border-[#343942] dark:bg-[#22252A] sm:p-8"
        role="alert"
      >
        <h1
          className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
          id="account-configuration-heading"
        >
          Account configuration incomplete — no company assigned
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
          Your account is missing a valid company or module assignment. Please
          contact your administrator.
        </p>
        <button
          className="mt-5 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={() => {
            logout()
            navigate('/login', { replace: true })
          }}
          type="button"
        >
          Sign out
        </button>
      </section>
    </main>
  )
}

function hasValidAccountConfiguration(
  user: NonNullable<ReturnType<typeof useAuth>['user']>,
): boolean {
  if (typeof user.is_superuser !== 'boolean') return false
  if (user.is_superuser) {
    return user.company === null && Array.isArray(user.allowed_modules)
  }
  if (!user.company || !Array.isArray(user.company.enabled_modules)) return false
  if (user.role === 'ADMIN') return true
  return user.role === 'STAFF' && Array.isArray(user.allowed_modules)
}

function CompanyUserRoute() {
  const { user } = useAuth()
  if (!user || !hasValidAccountConfiguration(user)) {
    return <AccountConfigurationFallback />
  }
  if (user.is_superuser) return <Navigate to="/platform/companies" replace />
  return <Outlet />
}

export function AdminRoute({ children }: { children?: ReactNode }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <Navigate to="/" replace />
  return children ?? <Outlet />
}

function ModuleRoute({
  module,
  adminOnly = false,
}: {
  module: ModuleCode
  adminOnly?: boolean
}) {
  const { user } = useAuth()
  if (
    !hasModuleAccess(user, module) ||
    (adminOnly && !isCompanyAdmin(user))
  ) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

function SalesInvoiceEditRoute() {
  const { invoiceId } = useParams()
  const id = Number(invoiceId)
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <Navigate to="/sales" replace />
  }
  return <SalesInvoiceForm invoiceId={id} />
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<PlatformAdminRoute />}>
            <Route element={<AppShell />}>
              <Route path="platform/companies" element={<CompaniesPage />} />
              <Route
                path="platform/*"
                element={
                  <PagePlaceholder
                    title="Page not found"
                    description="The requested platform page could not be found."
                  />
                }
              />
            </Route>
          </Route>
          <Route element={<CompanyUserRoute />}>
            <Route element={<AppShell />}>
              <Route
                index
                element={<DashboardPage />}
              />
              <Route element={<ModuleRoute module="BILLING" />}>
                <Route path="sales" element={<SalesInvoicesPage />} />
                <Route path="sales/new" element={<SalesInvoiceForm />} />
                <Route path="sales/:invoiceId" element={<SalesInvoiceDetailPage />} />
                <Route
                  path="sales/:invoiceId/edit"
                  element={
                    <SalesInvoiceEditRoute />
                  }
                />
                <Route path="purchases" element={<PurchaseBillsPage />} />
                <Route path="purchases/new" element={<PurchaseBillFormPage />} />
                <Route path="purchases/:id/edit" element={<PurchaseBillFormPage />} />
                <Route path="purchases/:id" element={<PurchaseBillDetailPage />} />
              </Route>
              <Route element={<ModuleRoute module="PARTIES" />}>
                <Route path="parties" element={<PartiesPage />} />
              </Route>
              <Route element={<ModuleRoute module="INVENTORY" />}>
                <Route path="inventory/products" element={<ProductsPage />} />
                <Route path="inventory/stock-units" element={<StockUnitsPage />} />
              </Route>
              <Route element={<ModuleRoute module="SHIPPING" />}>
                <Route path="shipping" element={<ShipmentsPage />} />
              </Route>
              <Route element={<ModuleRoute module="ACCOUNTING" adminOnly />}>
                <Route path="money/contra" element={<ContraPage />} />
              </Route>
              <Route
                path="reports"
                element={
                  <AdminRoute>
                    <ReportsPage />
                  </AdminRoute>
                }
              />
              <Route element={<ModuleRoute module="ACCOUNTING" adminOnly />}>
                <Route path="books/ledgers" element={<LedgersPage />} />
                <Route path="books/vouchers" element={<VouchersPage />} />
                <Route path="money/payments" element={<PaymentsPage />} />
                <Route path="money/expenses" element={<ExpensesPage />} />
              </Route>
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<PagePlaceholder title="Page not found" description="The requested page could not be found." />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

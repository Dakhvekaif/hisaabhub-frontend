import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  FileText,
  Package,
  Truck,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Link } from 'react-router-dom'
import { formatDate, formatINR, parseApiError } from '../../lib/format'
import { useTheme } from '../../app/ThemeContext'
import { useAuth } from '../auth/AuthContext'
import { useLowStockReport } from '../reports/useLowStockReport'
import type { LowStockItem } from '../reports/lowStockApi'
import {
  getDashboardData,
  getIncomeExpenseReport,
  getRecentSalesInvoices,
  type DashboardData,
  type DashboardListResponse,
  type DashboardNumericValue,
  type DashboardSalesInvoice,
  type IncomeExpensePoint,
} from './dashboardApi'

function isCompanyAdmin(
  user: ReturnType<typeof useAuth>['user'],
): boolean {
  return Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.role === 'ADMIN',
  )
}

function hasModule(
  user: ReturnType<typeof useAuth>['user'],
  module: 'INVENTORY' | 'BILLING' | 'REPORTS',
): boolean {
  if (!user || user.is_superuser || user.company === null) return false
  return user.role === 'ADMIN'
    ? user.company.enabled_modules.includes(module)
    : user.allowed_modules.includes(module)
}

function getResults<T>(response: DashboardListResponse<T>): T[] {
  return Array.isArray(response) ? response : response.results
}

function getUnitsInStock(data: DashboardData): number | undefined {
  return data.total_in_stock_units ?? data.in_stock_units_count
}

function getNumericValue(value: DashboardNumericValue | null | undefined): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string' || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function formatAmount(amount: DashboardNumericValue | null | undefined): string {
  const numericAmount = getNumericValue(amount)
  return numericAmount === undefined ? '—' : formatINR(numericAmount)
}

function formatCount(count: DashboardNumericValue | null | undefined): string {
  const numericCount = getNumericValue(count)
  return numericCount === undefined ? '—' : numericCount.toLocaleString('en-IN')
}

function getPointValues(point: IncomeExpensePoint) {
  return {
    income: getNumericValue(point.income ?? point.total_income) ?? 0,
    expense: getNumericValue(point.expense ?? point.expenses ?? point.total_expense) ?? 0,
  }
}

function getCustomerName(invoice: DashboardSalesInvoice): string {
  if (typeof invoice.customer_name === 'string') return invoice.customer_name
  if (typeof invoice.customer === 'string') return invoice.customer
  return invoice.customer?.name ?? '—'
}

function getInvoiceDate(invoice: DashboardSalesInvoice): string {
  const date = invoice.invoice_date ?? invoice.date
  return date ? formatDate(date) : '—'
}

function getFriendlyWidgetError(error: unknown): string {
  const parsed = parseApiError(error)
  if (
    parsed.code === 'MODULE_DISABLED' ||
    parsed.code === 'MODULE_ACCESS_DENIED'
  ) {
    return parsed.message
  }
  return parsed.message
}

function WidgetError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      <p className="text-sm text-slate-500 dark:text-[#9CA3AF]">
        {getFriendlyWidgetError(error)}
      </p>
      <button
        className="text-sm font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900 dark:text-[#E5E7EB] dark:hover:text-white"
        onClick={retry}
        type="button"
      >
        Try again
      </button>
    </div>
  )
}

function WidgetUnavailable({ message }: { message: string }) {
  return (
    <div className="flex min-h-32 items-center justify-center px-4 py-6 text-center text-sm text-slate-500 dark:text-[#9CA3AF]">
      {message}
    </div>
  )
}

function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35] ${className}`}
    />
  )
}

function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
}: {
  label: string
  value: string
  subtext: React.ReactNode
  icon: typeof Boxes
}) {
  return (
    <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500 dark:text-[#9CA3AF]">
          {label}
        </p>
        <Icon aria-hidden="true" className="shrink-0 text-slate-400 dark:text-[#9CA3AF]" size={18} />
      </div>
      <p className="mt-4 text-right text-2xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-[#E5E7EB]">
        {value}
      </p>
      <div className="mt-1 text-right text-xs text-slate-500 dark:text-[#9CA3AF]">{subtext}</div>
    </article>
  )
}

function MetricSkeleton() {
  return (
    <div
      aria-label="Loading dashboard metric"
      aria-busy="true"
      className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5"
    >
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-5 h-7 w-36" />
      <Skeleton className="mt-3 h-3 w-32" />
    </div>
  )
}

function Panel({
  title,
  children,
  action,
  className = '',
}: {
  title: string
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A] ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-[#343942] sm:px-5">
        <h2 className="min-w-0 text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

function OperationalStrip({ data }: { data: DashboardData }) {
  const items = [
    { label: 'Draft invoices', value: formatCount(data.draft_invoices_count) },
    { label: 'Pending shipments', value: formatCount(data.pending_shipments_count) },
    { label: 'Low-stock items', value: formatCount(data.low_stock_count) },
    { label: 'Monthly purchases', value: formatAmount(data.month_purchases) },
    { label: 'Monthly expenses', value: formatAmount(data.month_expenses) },
  ]

  return (
    <div className="grid min-w-0 grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-[#343942] dark:border-[#343942] dark:bg-[#22252A] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5">
      {items.map((item) => (
        <div className="flex min-w-0 flex-col gap-1 px-4 py-3" key={item.label}>
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">{item.label}</p>
          <p className="text-right text-sm font-semibold text-slate-800 tabular-nums dark:text-[#E5E7EB]">{item.value}</p>
        </div>
      ))}
    </div>
  )
}

function IncomeExpenseChart({
  data,
  isLoading,
  error,
  retry,
  dark,
}: {
  data: IncomeExpensePoint[] | undefined
  isLoading: boolean
  error: unknown
  retry: () => void
  dark: boolean
}) {
  if (isLoading) {
    return <div aria-busy="true" className="p-5"><Skeleton className="h-56 w-full" /></div>
  }
  if (error) return <WidgetError error={error} retry={retry} />
  if (!data?.length) {
    return <WidgetUnavailable message="No income and expense data is available yet." />
  }

  const axisColor = dark ? '#9CA3AF' : '#64748B'
  const gridColor = dark ? '#343942' : '#E2E8F0'
  const tooltipStyle = {
    backgroundColor: dark ? '#22252A' : '#FFFFFF',
    border: `1px solid ${gridColor}`,
    borderRadius: '6px',
    color: dark ? '#E5E7EB' : '#0F172A',
  }
  const points = data.map((point) => ({
    month: point.month,
    ...getPointValues(point),
  }))

  return (
    <div className="h-64 min-w-0 w-full px-2 py-4 sm:h-72 sm:px-4">
      <ResponsiveContainer height="100%" width="100%">
        <BarChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
          <XAxis axisLine={false} dataKey="month" tick={{ fill: axisColor, fontSize: 11 }} tickLine={false} />
          <YAxis
            axisLine={false}
            tick={{ fill: axisColor, fontSize: 11 }}
            tickFormatter={(value: number) => `₹${Number(value).toLocaleString('en-IN')}`}
            tickLine={false}
            width={72}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => formatAmount(Number(value))}
            labelStyle={{ color: axisColor }}
          />
          <Bar dataKey="income" fill="#334E75" name="Income" radius={[3, 3, 0, 0]} />
          <Bar dataKey="expense" fill="#94A3B8" name="Expense" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function LowStockTable({
  items,
  isLoading,
  error,
  retry,
  staff = false,
}: {
  items: LowStockItem[] | undefined
  isLoading: boolean
  error: unknown
  retry: () => void
  staff?: boolean
}) {
  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-3 p-5">
        {[0, 1, 2].map((row) => <Skeleton className="h-9 w-full" key={row} />)}
      </div>
    )
  }
  if (error) return <WidgetError error={error} retry={retry} />
  if (!items?.length) return <WidgetUnavailable message="No low-stock products need attention." />

  return (
    <div className="w-full min-w-0 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-medium text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
          <tr>
            <th className="px-4 py-2.5 sm:px-5">Product</th>
            <th className="px-3 py-2.5 text-right">In stock</th>
            <th className="px-3 py-2.5 text-right">Threshold</th>
            <th className="px-3 py-2.5 text-right">Short by</th>
            <th className="px-4 py-2.5 text-right sm:px-5"> </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
          {items.map((item) => {
            return (
              <tr className="text-slate-700 dark:text-[#E5E7EB]" key={item.product_id}>
                <td className="px-4 py-3 sm:px-5">
                  <p className="font-medium">{item.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                    {[item.sku, item.category].filter(Boolean).join(' · ')}
                  </p>
                  {item.warehouses.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
                      {item.warehouses
                        .map(({ warehouse_name, in_stock_count }) => `${warehouse_name}: ${formatCount(in_stock_count)}`)
                        .join(' · ')}
                    </p>
                  )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCount(item.in_stock_count)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCount(item.min_stock_threshold)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCount(item.shortage_qty)}</td>
                <td className="px-4 py-3 text-right sm:px-5">
                  <Link
                    className="whitespace-nowrap text-xs font-medium text-slate-700 hover:text-slate-950 dark:text-[#E5E7EB] dark:hover:text-white"
                    to={`/purchases/new?product=${encodeURIComponent(String(item.product_id))}`}
                  >
                    Restock
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {staff && <span className="sr-only">Financial values are not shown.</span>}
    </div>
  )
}

function RecentInvoices({
  invoices,
  isLoading,
  error,
  retry,
}: {
  invoices: DashboardSalesInvoice[] | undefined
  isLoading: boolean
  error: unknown
  retry: () => void
}) {
  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-3 p-5">
        {[0, 1, 2].map((row) => <Skeleton className="h-9 w-full" key={row} />)}
      </div>
    )
  }
  if (error) return <WidgetError error={error} retry={retry} />
  if (!invoices?.length) return <WidgetUnavailable message="No sales invoices found." />

  return (
    <div className="w-full min-w-0 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-medium text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
          <tr>
            <th className="px-4 py-2.5 sm:px-5">Invoice</th>
            <th className="px-3 py-2.5">Customer</th>
            <th className="px-3 py-2.5">Date</th>
            <th className="px-4 py-2.5 sm:px-5">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
          {invoices.map((invoice) => (
            <tr className="text-slate-700 dark:text-[#E5E7EB]" key={invoice.id}>
              <td className="px-4 py-3 font-medium tabular-nums sm:px-5">
                {invoice.invoice_no ?? 'Draft (Unassigned)'}
              </td>
              <td className="px-3 py-3">{getCustomerName(invoice)}</td>
              <td className="px-3 py-3 tabular-nums">{getInvoiceDate(invoice)}</td>
              <td className="px-4 py-3 sm:px-5">
                {invoice.status ? (
                  <span className={`rounded-full px-2 py-1 text-xs ${getInvoiceStatusTone(invoice.status)}`}>
                    {invoice.status}
                  </span>
                ) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function getInvoiceStatusTone(status: string): string {
  switch (status.toUpperCase()) {
    case 'CONFIRMED':
    case 'PAID':
    case 'DELIVERED':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
    case 'PARTIAL':
    case 'SHIPPED':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
    case 'CANCELLED':
    case 'OVERDUE':
    case 'DAMAGED':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  }
}

function AdminMetrics({ data }: { data: DashboardData }) {
  const overdueTone =
    data.overdue_invoices_count !== undefined && data.overdue_invoices_count > 0
      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        icon={Boxes}
        label="Warehouse Stock Value"
        subtext={<>{formatCount(getUnitsInStock(data))} units in stock</>}
        value={formatAmount(data.inventory_valuation)}
      />
      <MetricCard
        icon={FileText}
        label="Monthly Sales"
        subtext={<>{formatAmount(data.today_sales)} today · {formatCount(data.today_confirmed_invoices_count)} invoices today</>}
        value={formatAmount(data.month_sales)}
      />
      <MetricCard
        icon={Wallet}
        label="Cash & Bank Balance"
        subtext={<>Cash {formatAmount(data.cash_balance)} · Bank {formatAmount(data.bank_balance)}</>}
        value={formatAmount(data.cash_and_bank_total)}
      />
      <MetricCard
        icon={AlertTriangle}
        label="Pending Receivables"
        subtext={
          <span>
            Payables {formatAmount(data.total_payables)} ·{' '}
            <span className={`inline-flex rounded-full px-2 py-0.5 ${overdueTone}`}>
              {formatCount(data.overdue_invoices_count)} overdue
            </span>
          </span>
        }
        value={formatAmount(data.total_receivables)}
      />
    </div>
  )
}

function StaffMetrics({ data }: { data: DashboardData }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard icon={Boxes} label="Units In Stock" subtext="Across your warehouses" value={formatCount(getUnitsInStock(data))} />
      <MetricCard icon={Package} label="Low-Stock Items" subtext="Products to review" value={formatCount(data.low_stock_count)} />
      <MetricCard icon={Truck} label="Pending Shipments" subtext="Awaiting fulfillment" value={formatCount(data.pending_shipments_count)} />
      <MetricCard icon={FileText} label="Invoices Today" subtext={`${formatCount(data.draft_invoices_count)} drafts`} value={formatCount(data.today_confirmed_invoices_count)} />
    </div>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const { theme } = useTheme()
  const admin = isCompanyAdmin(user)
  const inventoryEnabled = hasModule(user, 'INVENTORY')
  const billingEnabled = hasModule(user, 'BILLING')
  const reportsEnabled = admin && hasModule(user, 'REPORTS')
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', user?.id],
    queryFn: getDashboardData,
    enabled: Boolean(user && !user.is_superuser && user.company !== null),
  })
  const reportQuery = useQuery({
    queryKey: ['dashboard-income-expense', user?.id],
    queryFn: getIncomeExpenseReport,
    enabled: reportsEnabled,
  })
  const lowStockQuery = useLowStockReport()
  const invoicesQuery = useQuery({
    queryKey: ['dashboard-sales-invoices', user?.id],
    queryFn: getRecentSalesInvoices,
    enabled: billingEnabled,
  })

  const incomeExpense = reportQuery.data
    ? getResults(reportQuery.data as DashboardListResponse<IncomeExpensePoint>)
    : undefined
  const lowStock = lowStockQuery.data?.items
  const invoices = invoicesQuery.data ? getResults(invoicesQuery.data) : undefined
  const data = dashboardQuery.data

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            A clear view of your business and day-to-day operations.
          </p>
        </div>
        {data?.as_of && (
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            As of {formatDate(data.as_of)}
            {data.month_start && ` · Month from ${formatDate(data.month_start)}`}
          </p>
        )}
      </header>

      {dashboardQuery.isLoading ? (
        <div aria-busy="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <MetricSkeleton key={item} />)}
        </div>
      ) : dashboardQuery.error ? (
        <Panel title="Dashboard data">
          <WidgetError error={dashboardQuery.error} retry={() => void dashboardQuery.refetch()} />
        </Panel>
      ) : data ? (
        <>
          {admin ? (
            <>
              <AdminMetrics data={data} />
              <OperationalStrip data={data} />
              <div className={`grid min-w-0 grid-cols-1 gap-5 ${reportsEnabled ? 'xl:grid-cols-2' : ''}`}>
                {reportsEnabled && (
                  <Panel title="Income vs. Expense">
                    <IncomeExpenseChart
                      data={incomeExpense}
                      dark={theme === 'dark'}
                      error={reportQuery.error}
                      isLoading={reportQuery.isLoading}
                      retry={() => void reportQuery.refetch()}
                    />
                  </Panel>
                )}
                <Panel title="Low-Stock Alert">
                  {inventoryEnabled ? (
                    <LowStockTable
                      error={lowStockQuery.error}
                      isLoading={lowStockQuery.isLoading}
                      items={lowStock}
                      retry={() => void lowStockQuery.refetch()}
                    />
                  ) : (
                    <WidgetUnavailable message="Inventory is not enabled for this company." />
                  )}
                </Panel>
              </div>
              <Panel
                action={
                  billingEnabled ? (
                    <Link className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]" to="/sales">
                      All invoices <ArrowUpRight aria-hidden="true" size={14} />
                    </Link>
                  ) : undefined
                }
                title="Recent Sales Invoices"
              >
                {billingEnabled ? (
                  <RecentInvoices
                    error={invoicesQuery.error}
                    invoices={invoices}
                    isLoading={invoicesQuery.isLoading}
                    retry={() => void invoicesQuery.refetch()}
                  />
                ) : (
                  <WidgetUnavailable message="Billing is not enabled for this company." />
                )}
              </Panel>
            </>
          ) : (
            <>
              <StaffMetrics data={data} />
              {inventoryEnabled && (
                <Panel title="Low-Stock Alert">
                  <LowStockTable
                    error={lowStockQuery.error}
                    isLoading={lowStockQuery.isLoading}
                    items={lowStock}
                    retry={() => void lowStockQuery.refetch()}
                    staff
                  />
                </Panel>
              )}
              {billingEnabled && (
                <Panel
                  action={
                    <Link className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]" to="/sales">
                      All invoices <ArrowUpRight aria-hidden="true" size={14} />
                    </Link>
                  }
                  title="Recent Sales Invoices"
                >
                  <RecentInvoices
                    error={invoicesQuery.error}
                    invoices={invoices}
                    isLoading={invoicesQuery.isLoading}
                    retry={() => void invoicesQuery.refetch()}
                  />
                </Panel>
              )}
            </>
          )}
        </>
      ) : (
        <Panel title="Dashboard data">
          <WidgetUnavailable message="Dashboard data is not available." />
        </Panel>
      )}
    </div>
  )
}

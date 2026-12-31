import { useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Download, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../auth/AuthContext'
import { formatDate, formatINR, parseApiError } from '../../lib/format'
import { NetGstRow } from './NetGstRow'
import {
  exportBalanceSheetReport,
  exportIncomeVsExpenseReport,
  getBalanceSheetReport,
  getIncomeVsExpenseReport,
  type BalanceSheetReportData,
  type IncomeVsExpenseReportData,
  type LedgerBreakdownItem,
} from './reportsApi'

function isCompanyAdmin(user: ReturnType<typeof useAuth>['user']): boolean {
  return Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.role === 'ADMIN',
  )
}

function hasModule(
  user: ReturnType<typeof useAuth>['user'],
  module: 'REPORTS',
): boolean {
  if (!user || user.is_superuser || user.company === null) return false
  return user.company.enabled_modules.includes(module)
}

function getTodayInKolkata(): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function getMonthStartInKolkata(): string {
  return `${getTodayInKolkata().slice(0, 7)}-01`
}

function formatAmount(value: string): string {
  const amount = Number(value)
  return formatINR(Number.isFinite(amount) ? amount : 0)
}

function ReportAmountRow({
  label,
  amount,
  emphasized = false,
  deduction = false,
}: {
  label: string
  amount: string
  emphasized?: boolean
  deduction?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span
        className={
          emphasized
            ? 'text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]'
            : 'text-sm text-slate-700 dark:text-[#E5E7EB]'
        }
      >
        {label}
      </span>
      <span
        className={`shrink-0 text-right text-sm tabular-nums ${
          emphasized
            ? 'font-semibold text-slate-900 dark:text-[#E5E7EB]'
            : 'text-slate-700 dark:text-[#E5E7EB]'
        }`}
      >
        {deduction ? '− ' : ''}
        {formatAmount(amount)}
      </span>
    </div>
  )
}

function LedgerBreakdown({
  items,
  showDutiesTaxCredits = false,
}: {
  items: LedgerBreakdownItem[]
  showDutiesTaxCredits?: boolean
}) {
  if (items.length === 0) return null

  return (
    <details className="border-t border-slate-100 pt-2 dark:border-[#343942]">
      <summary className="cursor-pointer py-2 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
        Ledger breakdown ({items.length})
      </summary>
      <div className="divide-y divide-slate-100 dark:divide-[#343942]">
        {items.map((item, index) => {
          const amount = Number(item.amount)
          const isDutiesTaxCredit =
            showDutiesTaxCredits &&
            item.group.trim().toLowerCase() === 'duties & taxes' &&
            Number.isFinite(amount) &&
            amount < 0

          return (
            <div
              className="flex items-center justify-between gap-4 py-2"
              key={`${item.ledger}-${item.group}-${index}`}
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-700 dark:text-[#E5E7EB]">
                  {item.ledger}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                  {item.group}
                </p>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2">
                {isDutiesTaxCredit && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    Credit
                  </span>
                )}
                <span className="text-right text-sm tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                  {isDutiesTaxCredit
                    ? formatINR(Math.abs(amount))
                    : formatAmount(item.amount)}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </details>
  )
}

function BalanceSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section>
      <h2 className="border-b border-slate-200 pb-2 text-sm font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
        {title}
      </h2>
      <div className="divide-y divide-slate-100 dark:divide-[#343942]">
        {children}
      </div>
    </section>
  )
}

function BalanceSheet({ data }: { data: BalanceSheetReportData }) {
  return (
    <div className="space-y-6">
      <BalanceSection title="Assets">
        <ReportAmountRow label="Cash and bank" amount={data.assets.cash_and_bank} />
        <ReportAmountRow
          label="Accounts receivable"
          amount={data.assets.accounts_receivable}
        />
        <ReportAmountRow
          label="Inventory valuation"
          amount={data.assets.inventory_valuation}
        />
        <p className="pb-3 text-xs text-slate-500 dark:text-[#9CA3AF]">
          <span className="tabular-nums">
            {data.assets.inventory_units_count.toLocaleString('en-IN')}
          </span>{' '}
          inventory units
        </p>
        <ReportAmountRow label="Other assets" amount={data.assets.other_assets} />
        <ReportAmountRow
          label="Total assets"
          amount={data.assets.total_assets}
          emphasized
        />
        <LedgerBreakdown items={data.assets.ledger_breakdown} />
      </BalanceSection>

      <BalanceSection title="Liabilities">
        <ReportAmountRow
          label="Accounts payable"
          amount={data.liabilities.accounts_payable}
        />
        <NetGstRow rawAmount={data.liabilities.net_gst_payable} />
        <ReportAmountRow
          label="Unpaid expenses"
          amount={data.liabilities.unpaid_expenses}
        />
        <ReportAmountRow
          label="Other liabilities"
          amount={data.liabilities.other_liabilities}
        />
        <ReportAmountRow
          label="Total liabilities"
          amount={data.liabilities.total_liabilities}
          emphasized
        />
        <LedgerBreakdown
          items={data.liabilities.ledger_breakdown}
          showDutiesTaxCredits
        />
      </BalanceSection>

      <BalanceSection title="Equity">
        <ReportAmountRow label="Capital" amount={data.equity.capital} />
        <ReportAmountRow
          label="Retained earnings"
          amount={data.equity.retained_earnings}
        />
        <ReportAmountRow
          label="Total equity"
          amount={data.equity.total_equity}
          emphasized
        />
        <LedgerBreakdown items={data.equity.ledger_breakdown} />
      </BalanceSection>

      <section className="rounded-md bg-slate-50 p-4 dark:bg-[#2A2E35]">
        <div className="divide-y divide-slate-200 dark:divide-[#343942]">
          <ReportAmountRow label="Total assets" amount={data.total_assets} emphasized />
          <ReportAmountRow
            label="Total liabilities and equity"
            amount={data.total_liabilities_and_equity}
            emphasized
          />
          <ReportAmountRow label="Difference" amount={data.difference} emphasized />
        </div>
        <span
          className={
            data.is_balanced
              ? 'mt-3 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'mt-3 inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
          }
        >
          {data.is_balanced ? 'Balanced' : 'Not balanced'}
        </span>
      </section>
    </div>
  )
}

function IncomeVsExpense({ data }: { data: IncomeVsExpenseReportData }) {
  return (
    <div className="space-y-6">
      <BalanceSection title="Profit & Loss">
        <ReportAmountRow label="Revenue" amount={data.revenue} />
        <ReportAmountRow
          label="Opening inventory"
          amount={data.opening_inventory}
        />
        <ReportAmountRow label="Purchases" amount={data.purchases} />
        <ReportAmountRow
          label="Less: Closing inventory"
          amount={data.closing_inventory}
          deduction
        />
        <ReportAmountRow label="Cost of goods sold" amount={data.cogs} emphasized />
        <ReportAmountRow label="Gross profit" amount={data.gross_profit} emphasized />
        <ReportAmountRow
          label="Operating expenses"
          amount={data.operating_expenses_total}
        />
        <ReportAmountRow label="Net profit" amount={data.net_profit} emphasized />
      </BalanceSection>

      <BalanceSection title="Operating expense breakdown">
        {data.operating_expenses.length === 0 ? (
          <p className="py-4 text-sm text-slate-500 dark:text-[#9CA3AF]">
            No operating expenses for this period.
          </p>
        ) : (
          data.operating_expenses.map((item) => (
            <div
              className="flex items-center justify-between gap-4 py-3"
              key={item.ledger_id}
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-700 dark:text-[#E5E7EB]">
                  {item.ledger_name}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                  {item.group_name}
                </p>
              </div>
              <span className="shrink-0 text-right text-sm tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                {formatAmount(item.amount)}
              </span>
            </div>
          ))
        )}
      </BalanceSection>

      <section>
        <h2 className="border-b border-slate-200 pb-2 text-sm font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
          Monthly breakdown
        </h2>
        {data.monthly_breakdown.length === 0 ? (
          <p className="py-4 text-sm text-slate-500 dark:text-[#9CA3AF]">
            No monthly activity for this period.
          </p>
        ) : (
          <div className="mt-2 w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-[#343942] dark:text-[#9CA3AF]">
                  <th className="py-2 text-left font-medium">Month</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                  <th className="py-2 text-right font-medium">Purchases</th>
                  <th className="py-2 text-right font-medium">Operating expenses</th>
                  <th className="py-2 text-right font-medium">Net cash flow P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {data.monthly_breakdown.map((item) => (
                  <tr key={item.month}>
                    <th className="py-3 text-left font-medium text-slate-700 dark:text-[#E5E7EB]">
                      {formatMonth(item.month)}
                    </th>
                    <td className="py-3 text-right tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                      {formatAmount(item.revenue)}
                    </td>
                    <td className="py-3 text-right tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                      {formatAmount(item.purchases)}
                    </td>
                    <td className="py-3 text-right tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                      {formatAmount(item.operating_expenses)}
                    </td>
                    <td className="py-3 text-right tabular-nums font-medium text-slate-900 dark:text-[#E5E7EB]">
                      {formatAmount(item.net_cash_flow_pl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function formatMonth(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return month
  const date = new Date(`${month}-01T00:00:00+05:30`)
  if (Number.isNaN(date.getTime())) return month
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export function ReportsPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<'balance-sheet' | 'income-vs-expense'>(
    'balance-sheet',
  )
  const [asOf, setAsOf] = useState(getTodayInKolkata)
  const [from, setFrom] = useState(getMonthStartInKolkata)
  const [to, setTo] = useState(getTodayInKolkata)
  const isReportsAdmin = isCompanyAdmin(user) && hasModule(user, 'REPORTS')
  const reportQuery = useQuery({
    queryKey: ['reports-balance-sheet', user?.id, asOf],
    queryFn: () => getBalanceSheetReport(asOf),
    enabled: isReportsAdmin && activeTab === 'balance-sheet' && asOf.length > 0,
  })
  const incomeVsExpenseQuery = useQuery({
    queryKey: ['reports-income-vs-expense', user?.id, from, to],
    queryFn: () => getIncomeVsExpenseReport(from, to),
    enabled:
      isReportsAdmin &&
      activeTab === 'income-vs-expense' &&
      from.length > 0 &&
      to.length > 0 &&
      from <= to,
  })
  const exportMutation = useMutation({
    mutationFn: () => exportBalanceSheetReport(asOf),
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const incomeVsExpenseExportMutation = useMutation({
    mutationFn: () => exportIncomeVsExpenseReport(from, to),
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const isExportPending =
    activeTab === 'balance-sheet'
      ? exportMutation.isPending
      : incomeVsExpenseExportMutation.isPending

  if (!isReportsAdmin) {
    return (
      <section
        className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#343942] dark:bg-[#22252A]"
        role="alert"
      >
        <h1 className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]">
          Reports are unavailable
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
          Reports are available to company administrators when the Reports
          module is enabled.
        </p>
      </section>
    )
  }

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Review your business performance and financial position.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {activeTab === 'balance-sheet' ? (
            <label className="grid gap-1 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
              As of
              <input
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => setAsOf(event.target.value)}
                type="date"
                value={asOf}
              />
            </label>
          ) : (
            <>
              <label className="grid gap-1 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
                From
                <input
                  className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                  onChange={(event) => setFrom(event.target.value)}
                  type="date"
                  value={from}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
                To
                <input
                  className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                  onChange={(event) => setTo(event.target.value)}
                  type="date"
                  value={to}
                />
              </label>
            </>
          )}
          <button
            className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            disabled={
              activeTab === 'balance-sheet'
                ? exportMutation.isPending || !asOf
                : incomeVsExpenseExportMutation.isPending ||
                  !from ||
                  !to ||
                  from > to
            }
            onClick={() => {
              if (activeTab === 'balance-sheet') {
                exportMutation.mutate()
              } else {
                incomeVsExpenseExportMutation.mutate()
              }
            }}
            type="button"
          >
            {isExportPending ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
            ) : (
              <Download aria-hidden="true" size={16} />
            )}
            Export Excel
          </button>
        </div>
      </header>

      <nav
        aria-label="Report tabs"
        className="flex gap-5 overflow-x-auto border-b border-slate-200 dark:border-[#343942]"
        role="tablist"
      >
        <button
          aria-selected={activeTab === 'balance-sheet'}
          className={`shrink-0 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium ${
            activeTab === 'balance-sheet'
              ? 'border-slate-900 text-slate-900 dark:border-[#60A5FA] dark:text-[#E5E7EB]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]'
          }`}
          onClick={() => setActiveTab('balance-sheet')}
          role="tab"
          type="button"
        >
          Balance Sheet
        </button>
        <button
          aria-selected={activeTab === 'income-vs-expense'}
          className={`shrink-0 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium ${
            activeTab === 'income-vs-expense'
              ? 'border-slate-900 text-slate-900 dark:border-[#60A5FA] dark:text-[#E5E7EB]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]'
          }`}
          onClick={() => setActiveTab('income-vs-expense')}
          role="tab"
          type="button"
        >
          Income vs. Expense
        </button>
      </nav>

      {activeTab === 'balance-sheet' ? (
        <section
          aria-labelledby="balance-sheet-heading"
          className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A] sm:p-6"
          role="tabpanel"
        >
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4 dark:border-[#343942]">
            <div>
              <h2
                className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
                id="balance-sheet-heading"
              >
                Balance Sheet
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
                Assets, liabilities and equity
              </p>
            </div>
            {reportQuery.data && (
              <p className="text-sm text-slate-500 dark:text-[#9CA3AF]">
                As of {formatDate(reportQuery.data.as_of)}
              </p>
            )}
          </div>

          {reportQuery.isLoading ? (
            <div
              aria-busy="true"
              className="flex items-center gap-2 py-10 text-sm text-slate-500 dark:text-[#9CA3AF]"
              role="status"
            >
              <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
              Loading balance sheet…
            </div>
          ) : reportQuery.isError ? (
            <div
              className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              role="alert"
            >
              {parseApiError(reportQuery.error).message}
            </div>
          ) : reportQuery.data ? (
            <BalanceSheet data={reportQuery.data} />
          ) : (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-[#9CA3AF]">
              Choose a date to view the balance sheet.
            </p>
          )}
        </section>
      ) : (
        <section
          aria-labelledby="income-vs-expense-heading"
          className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A] sm:p-6"
          role="tabpanel"
        >
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4 dark:border-[#343942]">
            <div>
              <h2
                className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
                id="income-vs-expense-heading"
              >
                Income vs. Expense (Profit &amp; Loss)
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
                Revenue, cost of goods sold and operating expenses
              </p>
            </div>
            {incomeVsExpenseQuery.data && (
              <p className="text-sm text-slate-500 dark:text-[#9CA3AF]">
                {formatDate(incomeVsExpenseQuery.data.from_date)} –{' '}
                {formatDate(incomeVsExpenseQuery.data.to_date)}
              </p>
            )}
          </div>

          {from && to && from > to ? (
            <p
              className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              role="alert"
            >
              The start date must be on or before the end date.
            </p>
          ) : incomeVsExpenseQuery.isLoading ? (
            <div
              aria-busy="true"
              className="flex items-center gap-2 py-10 text-sm text-slate-500 dark:text-[#9CA3AF]"
              role="status"
            >
              <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
              Loading profit and loss…
            </div>
          ) : incomeVsExpenseQuery.isError ? (
            <div
              className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              role="alert"
            >
              {parseApiError(incomeVsExpenseQuery.error).message}
            </div>
          ) : incomeVsExpenseQuery.data ? (
            <IncomeVsExpense data={incomeVsExpenseQuery.data} />
          ) : (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-[#9CA3AF]">
              Choose a date range to view the profit and loss report.
            </p>
          )}
        </section>
      )}
    </div>
  )
}

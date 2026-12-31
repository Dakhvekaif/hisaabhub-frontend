import axios from 'axios'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { useAccountingDropdowns } from '../useAccountingDropdowns'
import {
  cancelExpense,
  listExpenses,
  type Expense,
  type ExpenseStatus,
} from './expensesApi'
import { ExpenseFormDrawer } from './ExpenseFormDrawer'

const pageSize = 20
type ExpenseStatusFilter = 'ALL' | ExpenseStatus

function formatAmount(value: string): string {
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function getExpensesErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return 'Expenses could not be found. Try changing your filters.'
  }
  return parseApiError(error).message
}

function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
  const isConfirmed = status === 'CONFIRMED'
  return (
    <span
      className={
        isConfirmed
          ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
      }
    >
      {status}
    </span>
  )
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-[#343942]">
      <p className="text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
        Page {page.toLocaleString('en-IN')} of{' '}
        {Math.max(totalPages, 1).toLocaleString('en-IN')}
      </p>
      <div className="flex gap-2">
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          type="button"
        >
          Previous
        </button>
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          type="button"
        >
          Next
        </button>
      </div>
    </div>
  )
}

export function ExpensesPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const dropdownsQuery = useAccountingDropdowns()
  const expenseLedgers = dropdownsQuery.data?.expense_ledgers ?? []
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [expenseLedger, setExpenseLedger] = useState('')
  const [expenseDate, setExpenseDate] = useState('')
  const [status, setStatus] = useState<ExpenseStatusFilter>('ALL')
  const [page, setPage] = useState(1)
  const [expenseToCancel, setExpenseToCancel] = useState<Expense | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [search])

  const expensesQuery = useQuery({
    queryKey: [
      'expenses',
      user?.id,
      debouncedSearch,
      expenseLedger,
      expenseDate,
      status,
      page,
      pageSize,
    ],
    queryFn: () =>
      listExpenses({
        page,
        page_size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(expenseLedger ? { expense_ledger: Number(expenseLedger) } : {}),
        ...(expenseDate ? { expense_date: expenseDate } : {}),
        ...(status === 'ALL' ? {} : { status }),
      }),
    enabled: isAuthorized,
  })

  const cancelMutation = useMutation({
    mutationFn: cancelExpense,
    onSuccess: async () => {
      await Promise.all(
        ['expenses', 'ledgers', 'dashboard', 'reports'].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      )
      setExpenseToCancel(null)
      toast.success('Expense cancelled.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!isAuthorized) return null

  const expenses = expensesQuery.data?.results ?? []
  const pagination = expensesQuery.data?.pagination

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Expenses
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Review and record business expenses.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={() => setIsFormOpen(true)}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Record Expense
        </button>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="w-full sm:min-w-[220px] sm:flex-1">
            <span className="sr-only">Search expenses</span>
            <span className="relative block">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]"
                size={16}
              />
              <input
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                placeholder="Search vendor, bill reference or voucher"
                value={search}
              />
            </span>
          </label>
          <label>
            <span className="sr-only">Filter expenses by category</span>
            <select
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[190px] sm:w-auto"
              onChange={(event) => {
                setExpenseLedger(event.target.value)
                setPage(1)
              }}
              value={expenseLedger}
            >
              <option value="">All expense categories</option>
              {expenseLedgers.map((ledger) => (
                <option key={ledger.id} value={ledger.id}>
                  {ledger.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter expenses by date</span>
            <input
              aria-label="Filter by expense date"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
              onChange={(event) => {
                setExpenseDate(event.target.value)
                setPage(1)
              }}
              type="date"
              value={expenseDate}
            />
          </label>
          <label>
            <span className="sr-only">Filter expenses by status</span>
            <select
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[150px] sm:w-auto"
              onChange={(event) => {
                setStatus(event.target.value as ExpenseStatusFilter)
                setPage(1)
              }}
              value={status}
            >
              <option value="ALL">All statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
        </div>

        {dropdownsQuery.isError && (
          <div
            className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
            role="alert"
          >
            Could not load expense categories:{' '}
            {parseApiError(dropdownsQuery.error).message}
          </div>
        )}

        {expensesQuery.isLoading ? (
          <div aria-busy="true" className="overflow-hidden">
            <div className="space-y-4 p-4">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  className="grid grid-cols-1 gap-4 sm:grid-cols-5"
                  key={index}
                >
                  {Array.from({ length: 5 }, (_, cell) => (
                    <div
                      className="h-5 animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35]"
                      key={cell}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : expensesQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {getExpensesErrorMessage(expensesQuery.error)}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void expensesQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : expenses.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No expenses found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the search or filters, or record an expense.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Date &amp; voucher</th>
                  <th className="px-3 py-3">Expense category</th>
                  <th className="px-3 py-3">Vendor &amp; bill ref</th>
                  <th className="px-3 py-3">Paid from</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {expenses.map((expense) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={expense.id}
                  >
                    <td className="px-4 py-3">
                      <p className="tabular-nums">
                        {formatDate(expense.expense_date)}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                        {expense.voucher_no || '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3">{expense.expense_ledger_name}</td>
                    <td className="px-3 py-3">
                      <p>{expense.vendor_name || '—'}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                        {expense.bill_reference || '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3">{expense.payment_ledger_name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(expense.amount)}
                    </td>
                    <td className="px-3 py-3">
                      {expense.status ? (
                        <ExpenseStatusBadge status={expense.status} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {expense.status === 'CONFIRMED' && (
                        <button
                          className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                          disabled={cancelMutation.isPending}
                          onClick={() => setExpenseToCancel(expense)}
                          type="button"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!expensesQuery.isLoading && !expensesQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {expenseToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="cancel-expense-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="dialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="cancel-expense-title"
            >
              Cancel this expense?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              This reverses the expense voucher and updates its accounting entries.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={cancelMutation.isPending}
                onClick={() => setExpenseToCancel(null)}
                type="button"
              >
                Keep expense
              </button>
              <button
                className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(expenseToCancel.id)}
                type="button"
              >
                {cancelMutation.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle
                      aria-hidden="true"
                      className="animate-spin"
                      size={15}
                    />
                    Cancelling…
                  </span>
                ) : (
                  'Cancel expense'
                )}
              </button>
            </div>
          </section>
        </div>
      )}

      {isFormOpen && (
        <ExpenseFormDrawer onClose={() => setIsFormOpen(false)} />
      )}
    </div>
  )
}

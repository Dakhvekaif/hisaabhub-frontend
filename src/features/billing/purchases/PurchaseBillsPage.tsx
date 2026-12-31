import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FilePlus2, LoaderCircle, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { listParties, type Party } from '../../parties/partiesApi'
import {
  listPurchaseBills,
  type PurchaseBillPaymentStatus,
  type PurchaseBillStatus,
} from './purchasesApi'

const pageSize = 20
type StatusFilter = 'ALL' | PurchaseBillStatus
type PaymentFilter = 'ALL' | PurchaseBillPaymentStatus

const statusFilters: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function getStatusTone(status: PurchaseBillStatus): string {
  if (status === 'DRAFT') {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  }
  if (status === 'CONFIRMED') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
}

function getPaymentTone(status: PurchaseBillPaymentStatus): string {
  if (status === 'PAID') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (status === 'PARTIAL') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
}

async function listAllVendors(): Promise<Party[]> {
  const types = ['VENDOR', 'BOTH'] as const
  const results = await Promise.all(
    types.map(async (party_type) => {
      const first = await listParties({
        page: 1,
        page_size: 100,
        party_type,
        is_active: true,
      })
      const rest = await Promise.all(
        Array.from(
          { length: Math.max(first.pagination.total_pages - 1, 0) },
          (_, index) =>
            listParties({
              page: index + 2,
              page_size: 100,
              party_type,
              is_active: true,
            }),
        ),
      )
      return [...first.results, ...rest.flatMap((page) => page.results)]
    }),
  )
  return [...new Map(results.flat().map((party) => [party.id, party])).values()]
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
      <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
        Page {page.toLocaleString('en-IN')} of {Math.max(totalPages, 1).toLocaleString('en-IN')}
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

export function PurchaseBillsPage() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [paymentStatus, setPaymentStatus] = useState<PaymentFilter>('ALL')
  const [vendor, setVendor] = useState('')
  const [page, setPage] = useState(1)
  const isAuthorized = hasModuleAccess(user, 'BILLING')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const billsQuery = useQuery({
    queryKey: [
      'purchase-bills',
      user?.id,
      debouncedSearch,
      status,
      paymentStatus,
      vendor,
      page,
      pageSize,
    ],
    queryFn: () =>
      listPurchaseBills({
        page,
        page_size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(status === 'ALL' ? {} : { status }),
        ...(paymentStatus === 'ALL' ? {} : { payment_status: paymentStatus }),
        ...(vendor ? { vendor: Number(vendor) } : {}),
      }),
    enabled: isAuthorized,
  })
  const vendorsQuery = useQuery({
    queryKey: ['purchase-bill-vendors', user?.id],
    queryFn: listAllVendors,
    enabled: isAuthorized,
    staleTime: 5 * 60 * 1000,
  })

  if (!isAuthorized) return null

  const bills = billsQuery.data?.results ?? []
  const pagination = billsQuery.data?.pagination

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Purchase Bills
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Record vendor bills and manage drafts through confirmation.
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          to="/purchases/new"
        >
          <FilePlus2 aria-hidden="true" size={16} />
          + New Purchase Bill
        </Link>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div className="flex flex-wrap gap-2" aria-label="Filter purchase bills by status">
            {statusFilters.map((filter) => (
              <button
                aria-pressed={status === filter.value}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  status === filter.value
                    ? 'bg-slate-900 text-white dark:bg-[#3B82F6]'
                    : 'border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }`}
                key={filter.value}
                onClick={() => {
                  setStatus(filter.value)
                  setPage(1)
                }}
                type="button"
              >
                {filter.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="relative w-full sm:min-w-[220px] sm:flex-1">
              <span className="sr-only">Search purchase bills</span>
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
                placeholder="Search bill number or vendor"
                value={search}
              />
            </label>
            <label>
              <span className="sr-only">Filter by payment status</span>
              <select
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[155px] sm:w-auto"
                onChange={(event) => {
                  setPaymentStatus(event.target.value as PaymentFilter)
                  setPage(1)
                }}
                value={paymentStatus}
              >
                <option value="ALL">All payments</option>
                <option value="UNPAID">Unpaid</option>
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by vendor</span>
              <select
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[180px] sm:w-auto"
                onChange={(event) => {
                  setVendor(event.target.value)
                  setPage(1)
                }}
                value={vendor}
              >
                <option value="">All vendors</option>
                {(vendorsQuery.data ?? []).map((party) => (
                  <option key={party.id} value={party.id}>{party.name}</option>
                ))}
              </select>
            </label>
          </div>
          {vendorsQuery.isError && (
            <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">
              Could not load the vendor filter: {parseApiError(vendorsQuery.error).message}
            </p>
          )}
        </div>

        {billsQuery.isLoading ? (
          <div
            aria-busy="true"
            className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]"
          >
            <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
            Loading purchase bills…
          </div>
        ) : billsQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(billsQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void billsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : bills.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No purchase bills found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the search or filters, or create a new purchase bill.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Vendor bill</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-3 py-3">Bill date</th>
                  <th className="px-3 py-3">Due date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {bills.map((bill) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={bill.id}
                  >
                    <td className="px-4 py-3">
                      <Link
                        className="font-medium tabular-nums text-slate-900 hover:underline dark:text-[#E5E7EB]"
                        to={`/purchases/${bill.id}`}
                      >
                        {bill.vendor_bill_no || `Purchase bill #${bill.id}`}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{bill.vendor_name}</td>
                    <td className="px-3 py-3 tabular-nums">{formatDate(bill.bill_date)}</td>
                    <td className="px-3 py-3 tabular-nums">{formatDate(bill.due_date)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusTone(bill.status)}`}>
                        {bill.status === 'DRAFT' ? 'Draft' : bill.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled'}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getPaymentTone(bill.payment_status)}`}>
                        {bill.payment_status === 'UNPAID' ? 'Unpaid' : bill.payment_status === 'PARTIAL' ? 'Partial' : 'Paid'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatAmount(bill.grand_total)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatAmount(bill.paid_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!billsQuery.isLoading && !billsQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>
    </div>
  )
}

import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FilePlus2, LoaderCircle, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { InvoicePaymentBadge, InvoiceStatusBadge } from './InvoiceBadges'
import {
  listSalesInvoices,
  type SalesInvoiceStatus,
} from './salesApi'

const pageSize = 20
type StatusFilter = 'ALL' | SalesInvoiceStatus

function getStatusFilter(value: string): StatusFilter {
  if (value === 'DRAFT' || value === 'CONFIRMED' || value === 'CANCELLED') {
    return value
  }
  return 'ALL'
}

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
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

export function SalesInvoicesPage() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [page, setPage] = useState(1)
  const deferredSearch = useDeferredValue(search.trim())
  const invoicesQuery = useQuery({
    queryKey: ['sales-invoices', user?.id, deferredSearch, status, page, pageSize],
    queryFn: () =>
      listSalesInvoices({
        page,
        page_size: pageSize,
        ...(deferredSearch ? { search: deferredSearch } : {}),
        ...(status === 'ALL' ? {} : { status }),
      }),
    enabled: hasModuleAccess(user, 'BILLING'),
  })

  if (!hasModuleAccess(user, 'BILLING')) return null

  const invoices = invoicesQuery.data?.results ?? []
  const pagination = invoicesQuery.data?.pagination

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Sales Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Create customer invoices and manage drafts through confirmation.
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          to="/sales/new"
        >
          <FilePlus2 aria-hidden="true" size={16} />
          New invoice
        </Link>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="relative w-full sm:min-w-[220px] sm:flex-1">
            <span className="sr-only">Search invoices</span>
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
              placeholder="Search invoice or customer"
              value={search}
            />
          </label>
          <label>
            <span className="sr-only">Filter by invoice status</span>
            <select
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[155px] sm:w-auto"
              onChange={(event) => {
                setStatus(getStatusFilter(event.target.value))
                setPage(1)
              }}
              value={status}
            >
              <option value="ALL">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
        </div>

        {invoicesQuery.isLoading ? (
          <div
            aria-busy="true"
            className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]"
          >
            <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
            Loading sales invoices…
          </div>
        ) : invoicesQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(invoicesQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void invoicesQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : invoices.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No sales invoices found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the search or filters, or create a new invoice.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-3 py-3">Invoice date</th>
                  <th className="px-3 py-3">Due date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {invoices.map((invoice) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={invoice.id}
                  >
                    <td className="px-4 py-3">
                      <Link
                        className="font-medium tabular-nums text-slate-900 hover:underline dark:text-[#E5E7EB]"
                        to={`/sales/${invoice.id}`}
                      >
                        {invoice.invoice_no ?? 'Draft (Unassigned)'}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{invoice.customer_display_name}</td>
                    <td className="px-3 py-3">{formatDate(invoice.invoice_date)}</td>
                    <td className="px-3 py-3">{formatDate(invoice.due_date)}</td>
                    <td className="px-3 py-3">
                      <InvoiceStatusBadge status={invoice.status} />
                    </td>
                    <td className="px-3 py-3">
                      <InvoicePaymentBadge status={invoice.payment_status} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(invoice.grand_total)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(invoice.paid_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!invoicesQuery.isLoading && !invoicesQuery.isError && pagination && (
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

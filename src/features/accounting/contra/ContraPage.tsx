import axios from 'axios'
import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { ContraFormDrawer } from './ContraFormDrawer'
import {
  listContraVouchers,
  type ContraVoucher,
} from './contraApi'

const pageSize = 20
type ReversalFilter = 'ALL' | 'REVERSED' | 'NOT_REVERSED'

function formatAmount(value: string | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function getAccountNames(voucher: ContraVoucher): {
  source: string
  destination: string
} {
  const source = voucher.entries.find(
    (entry) => Number(entry.credit ?? 0) > 0,
  )?.ledger_name
  const destination = voucher.entries.find(
    (entry) => Number(entry.debit ?? 0) > 0,
  )?.ledger_name
  return {
    source: source ?? '—',
    destination: destination ?? '—',
  }
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return 'Cash & Bank transfers could not be found. Try changing your filters.'
  }
  return parseApiError(error).message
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

function ReversalBadge({ isReversed }: { isReversed: boolean }) {
  return (
    <span
      className={
        isReversed
          ? 'inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
          : 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      }
    >
      {isReversed ? 'REVERSED' : 'POSTED'}
    </span>
  )
}

export function ContraPage() {
  const { user } = useAuth()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [reversal, setReversal] = useState<ReversalFilter>('ALL')
  const [page, setPage] = useState(1)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())

  const contraQuery = useQuery({
    queryKey: [
      'contra',
      user?.id,
      deferredSearch,
      date,
      reversal,
      page,
      pageSize,
    ],
    queryFn: () =>
      listContraVouchers({
        page,
        page_size: pageSize,
        ...(deferredSearch ? { search: deferredSearch } : {}),
        ...(date ? { date } : {}),
        ...(reversal === 'ALL'
          ? {}
          : { is_reversed: reversal === 'REVERSED' }),
      }),
    enabled: isAuthorized,
  })

  if (!isAuthorized) return null

  const vouchers = contraQuery.data?.results ?? []
  const pagination = contraQuery.data?.pagination

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Cash &amp; Bank Transfer
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Review and record transfers between cash and bank accounts.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={() => setIsFormOpen(true)}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          New Transfer
        </button>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="w-full sm:min-w-[220px] sm:flex-1">
            <span className="sr-only">Search cash and bank transfers</span>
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
                placeholder="Search voucher or narration"
                value={search}
              />
            </span>
          </label>
          <label>
            <span className="sr-only">Filter transfers by date</span>
            <input
              aria-label="Filter by transfer date"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
              onChange={(event) => {
                setDate(event.target.value)
                setPage(1)
              }}
              type="date"
              value={date}
            />
          </label>
          <label>
            <span className="sr-only">Filter transfers by reversal status</span>
            <select
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[150px] sm:w-auto"
              onChange={(event) => {
                setReversal(event.target.value as ReversalFilter)
                setPage(1)
              }}
              value={reversal}
            >
              <option value="ALL">All entries</option>
              <option value="NOT_REVERSED">Posted</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </label>
        </div>

        {contraQuery.isLoading ? (
          <div aria-busy="true" className="space-y-4 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-6" key={index}>
                {Array.from({ length: 6 }, (_, cell) => (
                  <div
                    className="h-5 animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35]"
                    key={cell}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : contraQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {getErrorMessage(contraQuery.error)}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void contraQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : vouchers.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No transfers found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the search or filters, or record a new transfer.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Date &amp; voucher</th>
                  <th className="px-3 py-3">From account</th>
                  <th className="px-3 py-3">To account</th>
                  <th className="px-3 py-3">Reference / Notes</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {vouchers.map((voucher) => {
                  const accounts = getAccountNames(voucher)
                  const amount =
                    voucher.entries.find(
                      (entry) => Number(entry.debit ?? 0) > 0,
                    )?.debit ??
                    voucher.entries.find(
                      (entry) => Number(entry.credit ?? 0) > 0,
                    )?.credit
                  return (
                    <tr
                      className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                      key={voucher.id}
                    >
                      <td className="px-4 py-3">
                        <p className="tabular-nums">{formatDate(voucher.date)}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                          {voucher.voucher_no || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-3">{accounts.source}</td>
                      <td className="px-3 py-3">{accounts.destination}</td>
                      <td className="px-3 py-3">
                        {voucher.narration || '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatAmount(amount)}
                      </td>
                      <td className="px-3 py-3">
                        <ReversalBadge isReversed={voucher.is_reversed} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!contraQuery.isLoading && !contraQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {isFormOpen && (
        <ContraFormDrawer onClose={() => setIsFormOpen(false)} />
      )}
    </div>
  )
}

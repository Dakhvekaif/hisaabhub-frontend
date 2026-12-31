import axios from 'axios'
import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Eye, Plus, Search } from 'lucide-react'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { ContraFormDrawer } from '../contra/ContraFormDrawer'
import { VoucherDetailDrawer } from './VoucherDetailDrawer'
import {
  listVouchers,
  voucherTypes,
  type Voucher,
  type VoucherType,
} from './vouchersApi'

const pageSize = 20
type ReversalFilter = 'ALL' | 'REVERSED' | 'NOT_REVERSED'
type VoucherTypeFilter = 'ALL' | VoucherType

function toCents(amount: string | undefined): number | null {
  if (!amount) return 0
  const parsed = Number(amount)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null
}

function formatVoucherAmount(voucher: Voucher): string {
  let total = 0
  for (const entry of voucher.entries) {
    const cents = toCents(entry.debit)
    if (cents === null) return '—'
    total += cents
  }
  return formatINR(total / 100)
}

function getAccountsSummary(voucher: Voucher): string {
  const debit = voucher.entries.find((entry) => (toCents(entry.debit) ?? 0) > 0)
  const credit = voucher.entries.find((entry) => (toCents(entry.credit) ?? 0) > 0)
  const summary =
    debit && credit
      ? `${debit.ledger_name} ← ${credit.ledger_name}`
      : voucher.entries[0]?.ledger_name ?? '—'
  const extraLines = Math.max(voucher.entries.length - 2, 0)
  return extraLines > 0 ? `${summary} +${extraLines} lines` : summary
}

function getVoucherErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return 'Vouchers could not be found. Try changing your filters.'
  }
  if (axios.isAxiosError(error) && error.response?.status === 403) {
    return 'You do not have permission to view accounting vouchers.'
  }
  return parseApiError(error).message
}

function getVoucherTypeTone(type: VoucherType): string {
  if (type === 'SALES' || type === 'RECEIPT') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (type === 'PURCHASE' || type === 'PAYMENT' || type === 'EXPENSE') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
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

export function VouchersPage() {
  const { user } = useAuth()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [voucherType, setVoucherType] = useState<VoucherTypeFilter>('ALL')
  const [reversal, setReversal] = useState<ReversalFilter>('ALL')
  const [page, setPage] = useState(1)
  const [selectedVoucherId, setSelectedVoucherId] = useState<number | null>(null)
  const [isContraFormOpen, setIsContraFormOpen] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())

  const vouchersQuery = useQuery({
    queryKey: [
      'vouchers',
      user?.id,
      deferredSearch,
      date,
      voucherType,
      reversal,
      page,
      pageSize,
    ],
    queryFn: () =>
      listVouchers({
        page,
        page_size: pageSize,
        ...(deferredSearch ? { search: deferredSearch } : {}),
        ...(date ? { date } : {}),
        ...(voucherType === 'ALL' ? {} : { voucher_type: voucherType }),
        ...(reversal === 'ALL'
          ? {}
          : { is_reversed: reversal === 'REVERSED' }),
      }),
    enabled: isAuthorized,
  })

  if (!isAuthorized) return null

  const vouchers = vouchersQuery.data?.results ?? []
  const pagination = vouchersQuery.data?.pagination
  const typeFilters: Array<{ value: VoucherTypeFilter; label: string }> = [
    { value: 'ALL', label: 'All' },
    ...voucherTypes.map((type) => ({ value: type, label: type })),
  ]

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Day Book
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Review posted accounting entries. Vouchers are read-only.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          onClick={() => setIsContraFormOpen(true)}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Contra Transfer
        </button>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="w-full sm:min-w-[220px] sm:flex-1">
              <span className="sr-only">Search vouchers</span>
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
              <span className="sr-only">Filter vouchers by date</span>
              <input
                aria-label="Filter by date"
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
              <span className="sr-only">Filter vouchers by reversal status</span>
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
          <div aria-label="Filter by voucher type" className="flex flex-wrap gap-2">
            {typeFilters.map((filter) => (
              <button
                aria-pressed={voucherType === filter.value}
                className={
                  voucherType === filter.value
                    ? 'rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-[#3B82F6] dark:text-white'
                    : 'rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }
                key={filter.value}
                onClick={() => {
                  setVoucherType(filter.value)
                  setPage(1)
                }}
                type="button"
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {vouchersQuery.isLoading ? (
          <div aria-busy="true" className="space-y-4 p-4" role="status">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-7" key={index}>
                {Array.from({ length: 7 }, (_, cell) => (
                  <div
                    className="h-5 animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35]"
                    key={cell}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : vouchersQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {getVoucherErrorMessage(vouchersQuery.error)}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void vouchersQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : vouchers.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No vouchers found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the date, type, or search filters to see accounting entries.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1180px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Voucher no.</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Narration &amp; reference</th>
                  <th className="px-3 py-3">Accounts summary</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {vouchers.map((voucher) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={voucher.id}
                  >
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {formatDate(voucher.date)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs tabular-nums">
                          {voucher.voucher_no || '—'}
                        </span>
                        {voucher.is_reversed && (
                          <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                            Reversed
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getVoucherTypeTone(voucher.voucher_type)}`}
                      >
                        {voucher.voucher_type}
                      </span>
                    </td>
                    <td className="max-w-[260px] px-3 py-3">
                      <p className="truncate" title={voucher.narration}>
                        {voucher.narration || '—'}
                      </p>
                      {voucher.reference_type && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-[#343942]">
                            {voucher.reference_type}
                            {voucher.reference_id === null
                              ? ''
                              : ` · #${voucher.reference_id}`}
                          </span>
                        </p>
                      )}
                    </td>
                    <td
                      className="max-w-[280px] truncate px-3 py-3"
                      title={getAccountsSummary(voucher)}
                    >
                      {getAccountsSummary(voucher)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {formatVoucherAmount(voucher)}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#22252A]"
                        onClick={() => setSelectedVoucherId(voucher.id)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!vouchersQuery.isLoading && !vouchersQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {selectedVoucherId !== null && (
        <VoucherDetailDrawer
          onClose={() => setSelectedVoucherId(null)}
          voucherId={selectedVoucherId}
        />
      )}
      {isContraFormOpen && (
        <ContraFormDrawer onClose={() => setIsContraFormOpen(false)} />
      )}
    </div>
  )
}

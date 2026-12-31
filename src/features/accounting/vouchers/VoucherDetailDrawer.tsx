import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { getVoucher, type Voucher } from './vouchersApi'

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return 'This voucher could not be found.'
  }
  if (axios.isAxiosError(error) && error.response?.status === 403) {
    return 'You do not have permission to view this voucher.'
  }
  return parseApiError(error).message
}

function toCents(amount: string | undefined): number {
  if (!amount) return 0
  const parsed = Number(amount)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}

function formatEntryAmount(amount: string | undefined): string {
  const cents = toCents(amount)
  return cents === 0 ? '—' : formatINR(cents / 100)
}

function VoucherMetadata({ voucher }: { voucher: Voucher }) {
  const metadata = [
    { label: 'Voucher no.', value: voucher.voucher_no || '—', mono: true },
    { label: 'Type', value: voucher.voucher_type },
    { label: 'Date', value: formatDate(voucher.date) },
    {
      label: 'Reference',
      value: voucher.reference_type
        ? `${voucher.reference_type}${voucher.reference_id === null ? '' : ` · #${voucher.reference_id}`}`
        : '—',
    },
  ]

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {metadata.map((item) => (
        <div key={item.label}>
          <dt className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
            {item.label}
          </dt>
          <dd
            className={`mt-1 text-sm text-slate-900 dark:text-[#E5E7EB] ${
              item.mono ? 'font-mono tabular-nums' : ''
            }`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function VoucherDetailDrawer({
  voucherId,
  onClose,
}: {
  voucherId: number
  onClose: () => void
}) {
  const { user } = useAuth()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const voucherQuery = useQuery({
    queryKey: ['voucher', user?.id, voucherId],
    queryFn: () => getVoucher(voucherId),
    enabled: isAuthorized,
  })

  const voucher = voucherQuery.data
  const totalDebit = voucher
    ? voucher.entries.reduce((total, entry) => total + toCents(entry.debit), 0)
    : 0
  const totalCredit = voucher
    ? voucher.entries.reduce((total, entry) => total + toCents(entry.credit), 0)
    : 0
  const isBalanced = totalDebit === totalCredit

  if (!isAuthorized) return null

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close voucher details"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="voucher-detail-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-4xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="voucher-detail-title"
            >
              {voucher?.voucher_no || 'Voucher details'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Read-only double-entry record.
            </p>
          </div>
          <button
            aria-label="Close voucher details"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {voucherQuery.isLoading ? (
            <div aria-busy="true" className="space-y-5" role="status">
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }, (_, index) => (
                  <div
                    className="h-12 animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35]"
                    key={index}
                  />
                ))}
              </div>
              <div className="h-48 animate-pulse rounded bg-slate-100 dark:bg-[#2A2E35]" />
            </div>
          ) : voucherQuery.isError ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
                {getErrorMessage(voucherQuery.error)}
              </p>
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                onClick={() => void voucherQuery.refetch()}
                type="button"
              >
                Try again
              </button>
            </div>
          ) : voucher ? (
            <div className="space-y-6">
              {voucher.is_reversed && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                  <span className="font-medium">Reversed</span>
                  {voucher.reversed_voucher !== null && (
                    <span className="text-xs">
                      Reversal voucher #{voucher.reversed_voucher}
                    </span>
                  )}
                </div>
              )}

              <VoucherMetadata voucher={voucher} />

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                  Narration
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#9CA3AF]">
                  {voucher.narration || '—'}
                </p>
              </div>

              <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200 dark:border-[#343942]">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                    <tr>
                      <th className="px-4 py-3">Ledger</th>
                      <th className="px-4 py-3 text-right">Debit</th>
                      <th className="px-4 py-3 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                    {voucher.entries.map((entry) => (
                      <tr
                        className="text-slate-700 dark:text-[#E5E7EB]"
                        key={entry.id}
                      >
                        <td className="px-4 py-3">
                          <p>{entry.ledger_name}</p>
                          <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">
                            {entry.ledger_code}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {formatEntryAmount(entry.debit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {formatEntryAmount(entry.credit)}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>Total</span>
                          <span
                            className={
                              isBalanced
                                ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            }
                          >
                            {isBalanced ? 'Balanced' : 'Unbalanced'}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        {formatINR(totalDebit / 100)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        {formatINR(totalCredit / 100)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

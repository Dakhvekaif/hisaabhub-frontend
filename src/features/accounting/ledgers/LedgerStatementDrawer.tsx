import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import {
  getLedgerStatement,
  type AccountingLedger,
  type LedgerStatementData,
} from '../accountingApi'

function getTodayInKolkata(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function getMonthStart(date: string): string {
  return `${date.slice(0, 7)}-01`
}

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(Math.abs(amount)) : '—'
}

function isStatementData(value: unknown): value is LedgerStatementData {
  return (
    typeof value === 'object' &&
    value !== null &&
    'ledger' in value &&
    typeof value.ledger === 'object' &&
    value.ledger !== null &&
    'id' in value.ledger &&
    typeof value.ledger.id === 'number' &&
    'name' in value.ledger &&
    typeof value.ledger.name === 'string' &&
    'code' in value.ledger &&
    (typeof value.ledger.code === 'string' || value.ledger.code === null) &&
    'group' in value.ledger &&
    typeof value.ledger.group === 'string' &&
    'nature' in value.ledger &&
    (value.ledger.nature === 'ASSET' ||
      value.ledger.nature === 'LIABILITY' ||
      value.ledger.nature === 'EQUITY' ||
      value.ledger.nature === 'INCOME' ||
      value.ledger.nature === 'EXPENSE') &&
    'from_date' in value &&
    (typeof value.from_date === 'string' || value.from_date === null) &&
    'to_date' in value &&
    (typeof value.to_date === 'string' || value.to_date === null) &&
    'opening_balance' in value &&
    typeof value.opening_balance === 'string' &&
    'opening_balance_type' in value &&
    (value.opening_balance_type === 'DR' ||
      value.opening_balance_type === 'CR') &&
    'period_debit_total' in value &&
    typeof value.period_debit_total === 'string' &&
    'period_credit_total' in value &&
    typeof value.period_credit_total === 'string' &&
    'closing_balance' in value &&
    typeof value.closing_balance === 'string' &&
    'closing_balance_type' in value &&
    (value.closing_balance_type === 'DR' ||
      value.closing_balance_type === 'CR') &&
    'entries' in value &&
    Array.isArray(value.entries) &&
    value.entries.every(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'entry_id' in entry &&
        typeof entry.entry_id === 'number' &&
        'voucher_id' in entry &&
        typeof entry.voucher_id === 'number' &&
        'date' in entry &&
        typeof entry.date === 'string' &&
        'voucher_no' in entry &&
        typeof entry.voucher_no === 'string' &&
        'voucher_type' in entry &&
        typeof entry.voucher_type === 'string' &&
        'narration' in entry &&
        typeof entry.narration === 'string' &&
        'is_reversed' in entry &&
        typeof entry.is_reversed === 'boolean' &&
        'debit' in entry &&
        typeof entry.debit === 'string' &&
        'credit' in entry &&
        typeof entry.credit === 'string' &&
        'running_balance' in entry &&
        typeof entry.running_balance === 'string' &&
        'running_balance_type' in entry &&
        (entry.running_balance_type === 'DR' ||
          entry.running_balance_type === 'CR'),
    )
  )
}

export function LedgerStatementDrawer({
  ledger,
  onClose,
}: {
  ledger: AccountingLedger
  onClose: () => void
}) {
  const { user } = useAuth()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const [to, setTo] = useState(getTodayInKolkata)
  const [from, setFrom] = useState(() => getMonthStart(getTodayInKolkata()))
  const hasValidDateRange = from !== '' && to !== '' && from <= to
  const statementQuery = useQuery({
    queryKey: ['ledger-statement', user?.id, ledger.id, from, to],
    queryFn: () => getLedgerStatement(ledger.id, from, to),
    enabled: isAuthorized && hasValidDateRange,
  })

  const statement =
    statementQuery.data && isStatementData(statementQuery.data)
      ? statementQuery.data
      : null

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close ledger statement"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="ledger-statement-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-5xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="ledger-statement-title"
            >
              {ledger.name} statement
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Review account activity and running balances.
            </p>
          </div>
          <button
            aria-label="Close ledger statement"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-6 py-4 dark:border-[#343942]">
          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
              htmlFor="statement-from"
            >
              From
            </label>
            <input
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
              id="statement-from"
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              type="date"
              value={from}
            />
          </div>
          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
              htmlFor="statement-to"
            >
              To
            </label>
            <input
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
              id="statement-to"
              min={from}
              onChange={(event) => setTo(event.target.value)}
              type="date"
              value={to}
            />
          </div>
          <p className="ml-auto text-sm text-slate-500 dark:text-[#9CA3AF]">
            {formatDate(from)} – {formatDate(to)}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-6">
          {from !== '' && to !== '' && from > to && (
            <p className="mb-4 text-sm text-rose-700 dark:text-rose-300" role="alert">
              The start date must be on or before the end date.
            </p>
          )}
          {hasValidDateRange && statementQuery.isLoading ? (
            <div
              aria-busy="true"
              className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]"
              role="status"
            >
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin"
                size={18}
              />
              Loading statement…
            </div>
          ) : hasValidDateRange && statementQuery.isError ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
                {parseApiError(statementQuery.error).message}
              </p>
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                onClick={() => void statementQuery.refetch()}
                type="button"
              >
                Try again
              </button>
            </div>
          ) : hasValidDateRange && statementQuery.data && !statement ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300" role="alert">
              The statement response did not contain the expected opening balance, transactions, and closing balance.
            </p>
          ) : hasValidDateRange && statement ? (
            <div className="space-y-4">
              <BalanceSummary
                label="Opening balance"
                type={statement.opening_balance_type}
                value={statement.opening_balance}
              />
              <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200 dark:border-[#343942]">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Voucher no.</th>
                      <th className="px-4 py-3">Narration</th>
                      <th className="px-4 py-3 text-right">Debit</th>
                      <th className="px-4 py-3 text-right">Credit</th>
                      <th className="px-4 py-3 text-right">Running balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                    {[...statement.entries]
                      .sort(
                        (first, second) =>
                          first.date.localeCompare(second.date) ||
                          first.entry_id - second.entry_id,
                      )
                      .map((entry) => (
                        <tr
                          className="text-slate-700 dark:text-[#E5E7EB]"
                          key={entry.entry_id}
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            {formatDate(entry.date)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            {entry.voucher_no || '—'}
                          </td>
                          <td className="px-4 py-3">
                            {entry.narration || '—'}
                          </td>
                          <AmountCell value={entry.debit} />
                          <AmountCell value={entry.credit} />
                          <AmountCell
                            type={entry.running_balance_type}
                            value={entry.running_balance}
                          />
                        </tr>
                      ))}
                    {statement.entries.length === 0 && (
                      <tr>
                        <td
                          className="px-4 py-10 text-center text-slate-500 dark:text-[#9CA3AF]"
                          colSpan={6}
                        >
                          No transactions in this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <BalanceSummary
                label="Closing balance"
                type={statement.closing_balance_type}
                value={statement.closing_balance}
              />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

function AmountCell({
  value,
  type,
}: {
  value: string | null | undefined
  type?: 'DR' | 'CR'
}) {
  return (
    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
      {formatAmount(value)}
      {type ? ` ${type}` : ''}
    </td>
  )
}

function BalanceSummary({
  label,
  value,
  type,
}: {
  label: string
  value: string
  type: 'DR' | 'CR'
}) {
  return (
    <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-4 py-3 dark:border-[#343942] dark:bg-[#2A2E35]">
      <span className="text-sm font-medium text-slate-700 dark:text-[#E5E7EB]">
        {label}
      </span>
      <span className="text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-[#E5E7EB]">
        {formatAmount(value)} {type}
      </span>
    </div>
  )
}

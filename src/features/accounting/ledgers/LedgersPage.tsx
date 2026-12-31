import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { LedgerFormDrawer } from './LedgerFormDrawer'
import { LedgerStatementDrawer } from './LedgerStatementDrawer'
import {
  createLedger,
  deleteLedger,
  listLedgers,
  updateLedger,
  type AccountingCategory,
  type AccountingLedger,
  type AccountingLedgerPayload,
} from '../accountingApi'
import { useAccountingDropdowns } from '../useAccountingDropdowns'

const pageSize = 20
const categories: Array<'ALL' | AccountingCategory> = [
  'ALL',
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'INCOME',
  'EXPENSE',
]
const categoryLabels: Record<'ALL' | AccountingCategory, string> = {
  ALL: 'All',
  ASSET: 'ASSET',
  LIABILITY: 'LIABILITY',
  EQUITY: 'Equity',
  INCOME: 'INCOME',
  EXPENSE: 'EXPENSE',
}

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(Math.abs(amount)) : '—'
}

export function LedgersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const dropdownsQuery = useAccountingDropdowns()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [category, setCategory] = useState<'ALL' | AccountingCategory>('ALL')
  const [group, setGroup] = useState('')
  const [page, setPage] = useState(1)
  const [ledgerToEdit, setLedgerToEdit] = useState<AccountingLedger | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [ledgerToDelete, setLedgerToDelete] = useState<AccountingLedger | null>(
    null,
  )
  const [ledgerForStatement, setLedgerForStatement] =
    useState<AccountingLedger | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [search])

  const ledgersQuery = useQuery({
    queryKey: [
      'ledgers',
      user?.id,
      debouncedSearch,
      category,
      group,
      page,
      pageSize,
    ],
    queryFn: () =>
      listLedgers({
        page,
        page_size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(category === 'ALL' ? {} : { nature: category }),
        ...(group ? { group: Number(group) } : {}),
      }),
    enabled: isAuthorized,
  })

  const invalidateLedgerData = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ledgers'] }),
      queryClient.invalidateQueries({ queryKey: ['accounting-dropdowns'] }),
      queryClient.invalidateQueries({ queryKey: ['ledger-statement'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['reports'] }),
    ])

  const saveMutation = useMutation({
    mutationFn: ({
      ledger,
      payload,
    }: {
      ledger: AccountingLedger | null
      payload: AccountingLedgerPayload
    }) =>
      ledger
        ? updateLedger(ledger.id, payload)
        : createLedger(payload),
    onSuccess: async (_saved, { ledger }) => {
      await invalidateLedgerData()
      toast.success(ledger ? 'Ledger updated.' : 'Ledger added.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteLedger,
    onSuccess: async () => {
      await invalidateLedgerData()
      toast.success('Ledger deleted.')
      setLedgerToDelete(null)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!isAuthorized) return null

  const ledgers = ledgersQuery.data?.results ?? []
  const pagination = ledgersQuery.data?.pagination
  const accountGroups = dropdownsQuery.data?.account_groups ?? []

  async function submitLedger(payload: AccountingLedgerPayload) {
    await saveMutation.mutateAsync({ ledger: ledgerToEdit, payload })
    setIsFormOpen(false)
    setLedgerToEdit(null)
  }

  function openCreateForm() {
    setLedgerToEdit(null)
    saveMutation.reset()
    setIsFormOpen(true)
  }

  function openEditForm(ledger: AccountingLedger) {
    setLedgerToEdit(ledger)
    saveMutation.reset()
    setIsFormOpen(true)
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Ledgers &amp; Statements
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Manage accounts and review their transaction history.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={openCreateForm}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Add Ledger
        </button>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div
            aria-label="Filter ledgers by category"
            className="flex flex-wrap gap-1"
            role="tablist"
          >
            {categories.map((item) => (
              <button
                aria-selected={category === item}
                className={
                  category === item
                    ? 'rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-900 dark:bg-[#2A2E35] dark:text-[#F3F4F6]'
                    : 'rounded-md px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }
                key={item}
                onClick={() => {
                  setCategory(item)
                  setPage(1)
                }}
                role="tab"
                type="button"
              >
                {categoryLabels[item]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="relative w-full sm:min-w-[220px] sm:flex-1">
              <span className="sr-only">Search ledgers</span>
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
                placeholder="Search ledgers"
                value={search}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              <span>Group</span>
              <select
                className="min-w-48 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => {
                  setGroup(event.target.value)
                  setPage(1)
                }}
                value={group}
              >
                <option value="">All groups</option>
                {(
                  [
                    'ASSET',
                    'LIABILITY',
                    'EQUITY',
                    'INCOME',
                    'EXPENSE',
                  ] as const
                ).map((groupCategory) => {
                  const matchingGroups = accountGroups.filter(
                    (item) => item.category === groupCategory,
                  )
                  if (matchingGroups.length === 0) return null
                  return (
                    <optgroup key={groupCategory} label={groupCategory}>
                      {matchingGroups.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                          {item.is_cash_or_bank_group ? ' · Cash/Bank' : ''}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
            </label>
          </div>
        </div>

        {dropdownsQuery.isError && (
          <p
            className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
            role="alert"
          >
            Could not load accounting account groups: {parseApiError(dropdownsQuery.error).message}
          </p>
        )}

        {ledgersQuery.isLoading ? (
          <div
            aria-busy="true"
            className="space-y-3 p-5"
            role="status"
          >
            {Array.from({ length: 5 }, (_, index) => (
              <div
                className="h-12 animate-pulse rounded-md bg-slate-100 dark:bg-[#2A2E35]"
                key={index}
              />
            ))}
            <span className="sr-only">Loading ledgers…</span>
          </div>
        ) : ledgersQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(ledgersQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void ledgersQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : ledgers.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <BookOpen
              aria-hidden="true"
              className="mb-3 text-slate-400 dark:text-[#9CA3AF]"
              size={22}
            />
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No ledgers found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Try another filter or add a ledger to your chart of accounts.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Ledger name</th>
                  <th className="px-4 py-3">Group &amp; category</th>
                  <th className="px-4 py-3 text-right">Opening balance</th>
                  <th className="px-4 py-3 text-right">Current balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {ledgers.map((ledger) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={ledger.id}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-[#E5E7EB]">
                        {ledger.name}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {ledger.is_system && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            System
                          </span>
                        )}
                        {ledger.is_cash_or_bank && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Cash/Bank
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p>{ledger.group_name || '—'}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {ledger.nature}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(ledger.opening_balance)}{' '}
                      <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {ledger.opening_balance_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(ledger.current_balance)}{' '}
                      <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {ledger.current_balance_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          aria-label={`View ${ledger.name} statement`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                          onClick={() => setLedgerForStatement(ledger)}
                          type="button"
                        >
                          Statement
                        </button>
                        {!ledger.is_system && (
                          <>
                            <button
                              aria-label={`Edit ${ledger.name}`}
                              className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                              onClick={() => openEditForm(ledger)}
                              type="button"
                            >
                              <Pencil aria-hidden="true" size={14} />
                              Edit
                            </button>
                            <button
                              aria-label={`Delete ${ledger.name}`}
                              className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                              onClick={() => {
                                deleteMutation.reset()
                                setLedgerToDelete(ledger)
                              }}
                              type="button"
                            >
                              <Trash2 aria-hidden="true" size={14} />
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!ledgersQuery.isLoading &&
          !ledgersQuery.isError &&
          pagination && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-[#343942]">
              <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
                Page {pagination.page.toLocaleString('en-IN')} of{' '}
                {Math.max(pagination.total_pages, 1).toLocaleString('en-IN')}
              </p>
              <div className="flex gap-2">
                <button
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  type="button"
                >
                  Previous
                </button>
                <button
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage(page + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          )}
      </section>

      {isFormOpen && (
        <LedgerFormDrawer
          accountGroups={accountGroups}
          isSaving={saveMutation.isPending}
          ledger={ledgerToEdit}
          onClose={() => {
            if (!saveMutation.isPending) {
              setIsFormOpen(false)
              setLedgerToEdit(null)
            }
          }}
          onSubmit={submitLedger}
        />
      )}

      {ledgerForStatement && (
        <LedgerStatementDrawer
          ledger={ledgerForStatement}
          onClose={() => setLedgerForStatement(null)}
        />
      )}

      {ledgerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="ledger-delete-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="alertdialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="ledger-delete-title"
            >
              Delete {ledgerToDelete.name}?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              This ledger will be removed from your chart of accounts.
            </p>
            {deleteMutation.isError && (
              <p className="mt-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
                {parseApiError(deleteMutation.error).message}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={deleteMutation.isPending}
                onClick={() => setLedgerToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-700 dark:hover:bg-rose-600"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(ledgerToDelete.id)}
                type="button"
              >
                {deleteMutation.isPending && (
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    size={15}
                  />
                )}
                Delete ledger
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { formatINR, parseApiError } from '../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../lib/modules'
import { useAuth } from '../auth/AuthContext'
import { PartyFormDrawer } from './PartyFormDrawer'
import {
  createParty,
  deleteParty,
  listParties,
  updateParty,
  type Party,
  type PartyPayload,
  type PartyType,
} from './partiesApi'

const pageSize = 20
type PartyFilter = 'ALL' | 'CUSTOMER' | 'VENDOR'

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

function PartyTypeBadge({ type }: { type: PartyType }) {
  const label =
    type === 'BOTH'
      ? 'Customer & Vendor'
      : type === 'CUSTOMER'
        ? 'Customer'
        : 'Vendor'
  return (
    <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
      {label}
    </span>
  )
}

function PartyBalance({ party }: { party: Party }) {
  if (party.current_balance == null) return <span>—</span>
  const amount = formatAmount(party.current_balance)
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="tabular-nums">{amount}</span>
      {party.current_balance_type && (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-[#343942] dark:text-[#D1D5DB]">
          {party.current_balance_type}
        </span>
      )}
    </span>
  )
}

export function PartiesPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filter, setFilter] = useState<PartyFilter>('ALL')
  const [page, setPage] = useState(1)
  const [drawerParty, setDrawerParty] = useState<Party | null>(null)
  const [newPartyType, setNewPartyType] =
    useState<Exclude<PartyType, 'BOTH'>>('CUSTOMER')
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [partyToDelete, setPartyToDelete] = useState<Party | null>(null)
  const canAccessParties = hasModuleAccess(user, 'PARTIES')
  const isAdmin = isCompanyAdmin(user)

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [search])

  const partiesQuery = useQuery({
    queryKey: [
      'parties',
      user?.id,
      filter,
      debouncedSearch,
      page,
      pageSize,
    ],
    queryFn: () =>
      listParties({
        page,
        page_size: pageSize,
        is_active: true,
        ...(filter === 'ALL' ? {} : { party_type: filter }),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      }),
    enabled: canAccessParties,
  })

  const saveMutation = useMutation({
    mutationFn: ({
      party,
      payload,
    }: {
      party: Party | null
      payload: PartyPayload
    }) => (party ? updateParty(party.id, payload) : createParty(payload)),
    onSuccess: async (_savedParty, { party }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['parties'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['ledgers'] }),
      ])
      toast.success(party ? 'Party updated.' : 'Party added.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteParty,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['parties'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['ledgers'] }),
      ])
      toast.success('Party deleted.')
      setPartyToDelete(null)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!canAccessParties) return null

  const parties = partiesQuery.data?.results ?? []
  const pagination = partiesQuery.data?.pagination
  const isSaving = saveMutation.isPending

  async function submitParty(payload: PartyPayload) {
    await saveMutation.mutateAsync({ party: drawerParty, payload })
    setIsDrawerOpen(false)
    setDrawerParty(null)
  }

  function openCreateDrawer(partyType: Exclude<PartyType, 'BOTH'>) {
    setDrawerParty(null)
    setNewPartyType(partyType)
    saveMutation.reset()
    setIsDrawerOpen(true)
  }

  function openEditDrawer(party: Party) {
    setDrawerParty(party)
    setNewPartyType(party.party_type === 'VENDOR' ? 'VENDOR' : 'CUSTOMER')
    saveMutation.reset()
    setIsDrawerOpen(true)
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Customers &amp; Vendors
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Manage the people and businesses you buy from and sell to.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            onClick={() => openCreateDrawer('CUSTOMER')}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Add Customer
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            onClick={() => openCreateDrawer('VENDOR')}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Add Vendor
          </button>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div aria-label="Filter parties by type" className="flex gap-1" role="tablist">
            {(
              [
                ['ALL', 'All'],
                ['CUSTOMER', 'Customers'],
                ['VENDOR', 'Vendors'],
              ] as const
            ).map(([type, label]) => (
              <button
                aria-selected={filter === type}
                className={
                  filter === type
                    ? 'rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-900 dark:bg-[#2A2E35] dark:text-[#F3F4F6]'
                    : 'rounded-md px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }
                key={type}
                onClick={() => {
                  setFilter(type)
                  setPage(1)
                }}
                role="tab"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative w-full sm:min-w-[220px] sm:flex-1">
            <span className="sr-only">Search customers and vendors</span>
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
              placeholder="Search name, phone, or GSTIN"
              value={search}
            />
          </label>
        </div>

        {partiesQuery.isLoading ? (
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
            <span className="sr-only">Loading customers and vendors…</span>
          </div>
        ) : partiesQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(partiesQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void partiesQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : parties.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No {filter === 'ALL' ? 'parties' : filter === 'CUSTOMER' ? 'customers' : 'vendors'} found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Try another search or add a new customer or vendor.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Terms / Credit limit</th>
                  {isAdmin && (
                    <th className="px-4 py-3 text-right">Balance</th>
                  )}
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {parties.map((party) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={party.id}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-[#E5E7EB]">
                        {party.name}
                      </p>
                      <PartyTypeBadge type={party.party_type} />
                      <p className="mt-1 font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {party.gstin || 'Unregistered'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{party.phone || '—'}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {party.email || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <p>{party.payment_terms_days.toLocaleString('en-IN')} days</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {party.credit_limit == null
                          ? 'No credit limit'
                          : formatAmount(party.credit_limit)}
                      </p>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right tabular-nums">
                        <PartyBalance party={party} />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          aria-label={`Edit ${party.name}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                          onClick={() => openEditDrawer(party)}
                          type="button"
                        >
                          <Pencil aria-hidden="true" size={14} />
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            aria-label={`Delete ${party.name}`}
                            className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                            onClick={() => {
                              deleteMutation.reset()
                              setPartyToDelete(party)
                            }}
                            type="button"
                          >
                            <Trash2 aria-hidden="true" size={14} />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!partiesQuery.isLoading && !partiesQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {isDrawerOpen && (
        <PartyFormDrawer
          initialPartyType={newPartyType}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) {
              setIsDrawerOpen(false)
              setDrawerParty(null)
            }
          }}
          onSubmit={submitParty}
          party={drawerParty}
        />
      )}

      {isAdmin && partyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="party-delete-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="alertdialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="party-delete-title"
            >
              Delete {partyToDelete.name}?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              This party will no longer be active in your company.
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
                onClick={() => setPartyToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-700 dark:hover:bg-rose-600"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(partyToDelete.id)}
                type="button"
              >
                {deleteMutation.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={14} />
                    Deleting…
                  </span>
                ) : (
                  'Delete party'
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

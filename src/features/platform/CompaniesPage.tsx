import { useDeferredValue, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  Check,
  ChevronDown,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDate, parseApiError } from '../../lib/format'
import { resolveMediaUrl } from '../../lib/api'
import { moduleRegistry } from '../../lib/modules'
import { CompanyFormDrawer } from './CompanyFormDrawer'
import {
  activateCompany,
  createCompany,
  deactivateCompany,
  listCompanies,
  type CompanyListParams,
  type CompanyMutationResult,
  type CompanyPayload,
  type PlatformCompany,
  updateCompany,
  uploadCompanyLogo,
} from './platformApi'

type StatusFilter = 'all' | 'active' | 'inactive'
type GstFilter = 'all' | 'registered' | 'unregistered'
type PendingStatusChange = {
  company: PlatformCompany
  activate: boolean
} | null

const queryKey = ['platform-companies'] as const

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.length > 1
    ? `${words[0][0]}${words[1][0]}`.toUpperCase()
    : (words[0]?.slice(0, 2) ?? 'CO').toUpperCase()
}

function getCompanyResults(
  response: Awaited<ReturnType<typeof listCompanies>>,
): PlatformCompany[] {
  return Array.isArray(response) ? response : response.results
}

export function CompaniesPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [gstFilter, setGstFilter] = useState<GstFilter>('all')
  const [drawerCompany, setDrawerCompany] = useState<PlatformCompany | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [pendingStatusChange, setPendingStatusChange] =
    useState<PendingStatusChange>(null)
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())

  const params: CompanyListParams = {
    ...(statusFilter === 'all' ? {} : { is_active: statusFilter === 'active' }),
    ...(gstFilter === 'all'
      ? {}
      : { is_gst_registered: gstFilter === 'registered' }),
    ...(deferredSearch ? { search: deferredSearch } : {}),
  }

  const companiesQuery = useQuery({
    queryKey: [...queryKey, params],
    queryFn: () => listCompanies(params),
  })

  const createMutation = useMutation({
    mutationFn: createCompany,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: PlatformCompany['id']
      payload: CompanyPayload
    }) => updateCompany(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })

  const statusMutation = useMutation({
    mutationFn: ({
      company,
      activate,
    }: {
      company: PlatformCompany
      activate: boolean
    }) =>
      activate
        ? activateCompany(company.id)
        : deactivateCompany(company.id),
    onSuccess: async (_company, variables) => {
      await queryClient.invalidateQueries({ queryKey })
      toast.success(
        variables.activate
          ? 'Company activated.'
          : 'Company deactivated.',
      )
      setPendingStatusChange(null)
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })

  async function saveCompany(payload: CompanyPayload, logo: File | null) {
    const company = drawerCompany
    try {
      const savedCompany: CompanyMutationResult | PlatformCompany = company
        ? await updateMutation.mutateAsync({ id: company.id, payload })
        : await createMutation.mutateAsync(payload)

      if (logo) {
        setIsUploadingLogo(true)
        try {
          await uploadCompanyLogo(savedCompany.id, logo)
          await queryClient.invalidateQueries({ queryKey })
        } catch (error) {
          await queryClient.invalidateQueries({ queryKey })
          throw new Error(
            `Company details were saved, but the logo upload failed: ${parseApiError(error).message}`,
          )
        } finally {
          setIsUploadingLogo(false)
        }
      }

      const initialAdmin =
        'initial_admin' in savedCompany
          ? savedCompany.initial_admin?.username
          : undefined
      toast.success(
        company
          ? 'Company details updated.'
          : initialAdmin
            ? `Company onboarded. Initial admin: ${initialAdmin}.`
            : 'Company onboarded successfully.',
      )
      setDrawerOpen(false)
      setDrawerCompany(null)
    } catch (error) {
      toast.error(parseApiError(error).message)
    }
  }

  const companies = companiesQuery.data
    ? getCompanyResults(companiesQuery.data)
    : []
  const isSaving =
    createMutation.isPending || updateMutation.isPending || isUploadingLogo
  const fieldClass =
    'h-9 appearance-none rounded-md border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-700 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Companies
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Onboard and manage Hisaab Hub customer companies.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={() => {
            setDrawerCompany(null)
            setDrawerOpen(true)
          }}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Onboard Company
        </button>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="relative w-full sm:min-w-[220px] sm:flex-1">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]"
              size={16}
            />
            <input
              aria-label="Search companies"
              className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:placeholder:text-[#9CA3AF] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, slug, GSTIN, email"
              type="search"
              value={search}
            />
          </label>
          <label className="relative">
            <span className="sr-only">Status</span>
            <select
              aria-label="Status filter"
              className={fieldClass}
              onChange={(event) =>
                setStatusFilter(event.target.value as StatusFilter)
              }
              value={statusFilter}
            >
              <option value="all">Status: All</option>
              <option value="active">Status: Active</option>
              <option value="inactive">Status: Inactive</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]"
              size={15}
            />
          </label>
          <label className="relative">
            <span className="sr-only">GST</span>
            <select
              aria-label="GST filter"
              className={fieldClass}
              onChange={(event) =>
                setGstFilter(event.target.value as GstFilter)
              }
              value={gstFilter}
            >
              <option value="all">GST: All</option>
              <option value="registered">GST: Registered</option>
              <option value="unregistered">GST: Unregistered</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]"
              size={15}
            />
          </label>
        </div>

        {companiesQuery.isLoading ? (
          <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
            Loading companies…
          </div>
        ) : companiesQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(companiesQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void companiesQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : companies.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
              <Building2 aria-hidden="true" size={20} />
            </div>
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              {deferredSearch || statusFilter !== 'all' || gstFilter !== 'all'
                ? 'No companies match these filters'
                : 'No companies onboarded yet'}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              {deferredSearch || statusFilter !== 'all' || gstFilter !== 'all'
                ? 'Try adjusting your search or filters.'
                : 'Create a company to get started.'}
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">GST status</th>
                  <th className="px-4 py-3">Enabled modules</th>
                  <th className="px-4 py-3">Subscription expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#343942]">
                {companies.map((company) => (
                  <tr
                    className="hover:bg-slate-50 dark:hover:bg-[#2A2E35]"
                    key={company.id}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {company.logo ? (
                          <img
                            alt=""
                            className="size-9 shrink-0 rounded-md border border-slate-200 object-contain dark:border-[#343942]"
                            src={resolveMediaUrl(company.logo)}
                          />
                        ) : (
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-[#343942] dark:text-[#E5E7EB]">
                            {initials(company.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900 dark:text-[#E5E7EB]">
                            {company.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-[#9CA3AF]">
                            {company.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {company.is_gst_registered ? (
                        <span className="inline-flex max-w-[190px] truncate rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          {company.gstin || 'Registered'}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Unregistered
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-[240px] flex-wrap gap-1">
                        {company.enabled_modules.map((moduleCode) => (
                          <span
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-[#343942] dark:text-[#D1D5DB]"
                            key={moduleCode}
                          >
                            {moduleRegistry[moduleCode]?.label ?? moduleCode}
                          </span>
                        ))}
                        {company.enabled_modules.length === 0 && (
                          <span className="text-xs text-slate-400 dark:text-[#9CA3AF]">
                            None
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-[#9CA3AF]">
                      {company.subscription_expires_at
                        ? formatDate(company.subscription_expires_at)
                        : 'No expiry'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          company.is_active
                            ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }
                      >
                        {company.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          aria-label={`Edit ${company.name}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                          onClick={() => {
                            setDrawerCompany(company)
                            setDrawerOpen(true)
                          }}
                          type="button"
                        >
                          <Pencil aria-hidden="true" size={14} />
                          Edit
                        </button>
                        <button
                          className={
                            company.is_active
                              ? 'inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30'
                              : 'inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30'
                          }
                          onClick={() =>
                            setPendingStatusChange({
                              company,
                              activate: !company.is_active,
                            })
                          }
                          type="button"
                        >
                          {company.is_active ? (
                            <X aria-hidden="true" size={14} />
                          ) : (
                            <Check aria-hidden="true" size={14} />
                          )}
                          {company.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {drawerOpen && (
        <CompanyFormDrawer
          company={drawerCompany}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) {
              setDrawerOpen(false)
              setDrawerCompany(null)
            }
          }}
          onSubmit={saveCompany}
        />
      )}

      {pendingStatusChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="status-confirm-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="alertdialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="status-confirm-title"
            >
              {pendingStatusChange.activate
                ? 'Activate company?'
                : 'Deactivate company?'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              {pendingStatusChange.activate
                ? `${pendingStatusChange.company.name} will be able to access Hisaab Hub again.`
                : `${pendingStatusChange.company.name} users will no longer be able to access Hisaab Hub.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={statusMutation.isPending}
                onClick={() => setPendingStatusChange(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(pendingStatusChange)}
                type="button"
              >
                {statusMutation.isPending
                  ? 'Updating…'
                  : pendingStatusChange.activate
                    ? 'Activate'
                    : 'Deactivate'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

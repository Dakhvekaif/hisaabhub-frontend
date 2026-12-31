import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, LoaderCircle, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { moduleRegistry } from '../../lib/modules'
import type { ModuleCode } from '../../types/api'
import { parseApiError } from '../../lib/format'
import { useAuth } from '../auth/AuthContext'
import { UserFormDrawer } from './UserFormDrawer'
import {
  createUser,
  deleteUser,
  listUsers,
  updateUser,
  type CompanyUser,
  type CompanyUserPayload,
} from './settingsApi'

const queryKey = ['company-users'] as const
type PendingDeactivation = CompanyUser | null

function getUserResults(
  response: Awaited<ReturnType<typeof listUsers>>,
): CompanyUser[] {
  return Array.isArray(response) ? response : response.results
}

function fullName(user: CompanyUser): string {
  return [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username
}

export function UsersTab() {
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()
  const [formUser, setFormUser] = useState<CompanyUser | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [pendingDeactivation, setPendingDeactivation] =
    useState<PendingDeactivation>(null)
  const enabledModules = currentUser?.company?.enabled_modules ?? []

  const usersQuery = useQuery({
    queryKey,
    queryFn: listUsers,
    enabled:
      currentUser?.is_superuser === false &&
      currentUser.company !== null &&
      currentUser.role === 'ADMIN',
  })

  const createMutation = useMutation({
    mutationFn: createUser,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
      toast.success('Team member added.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: CompanyUser['id']
      payload: CompanyUserPayload
    }) => updateUser(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
      toast.success('Team member updated.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const deactivateMutation = useMutation({
    mutationFn: deleteUser,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
      toast.success('Team member deactivated.')
      setPendingDeactivation(null)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  async function submitUser(payload: CompanyUserPayload) {
    try {
      if (formUser) {
        await updateMutation.mutateAsync({ id: formUser.id, payload })
      } else {
        await createMutation.mutateAsync(payload)
      }
      setIsDrawerOpen(false)
      setFormUser(null)
    } catch {
      // Mutation handlers show the API's actionable error message.
    }
  }

  async function activateUser(target: CompanyUser) {
    try {
      await updateMutation.mutateAsync({
        id: target.id,
        payload: { is_active: true },
      })
    } catch {
      // Mutation handlers show the API's actionable error message.
    }
  }

  const users = usersQuery.data ? getUserResults(usersQuery.data) : []
  const isSaving = createMutation.isPending || updateMutation.isPending

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Team members
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Manage users and their access to your company.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
          onClick={() => {
            setFormUser(null)
            setIsDrawerOpen(true)
          }}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Add user
        </button>
      </header>

      <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        {usersQuery.isLoading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
            Loading team members…
          </div>
        ) : usersQuery.isError ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(usersQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void usersQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No team members yet
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Add a user to give them access to this company.
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-3">Name / Username</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Effective modules</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#343942]">
              {users.map((teamUser) => (
                <tr
                  className="hover:bg-slate-50 dark:hover:bg-[#2A2E35]"
                  key={teamUser.id}
                >
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-[#E5E7EB]">
                      {fullName(teamUser)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                      @{teamUser.username}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-[#9CA3AF]">
                    {teamUser.email || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        teamUser.role === 'ADMIN'
                          ? 'inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          : 'inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      }
                    >
                      {teamUser.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex max-w-[260px] flex-wrap gap-1">
                      {teamUser.effective_modules.map((code: ModuleCode) => (
                        <span
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-[#343942] dark:text-[#D1D5DB]"
                          key={code}
                        >
                          {moduleRegistry[code]?.label ?? code}
                        </span>
                      ))}
                      {teamUser.effective_modules.length === 0 && (
                        <span className="text-xs text-slate-400 dark:text-[#9CA3AF]">
                          None
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        teamUser.is_active
                          ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }
                    >
                      {teamUser.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        aria-label={`Edit ${teamUser.username}`}
                        className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                        onClick={() => {
                          setFormUser(teamUser)
                          setIsDrawerOpen(true)
                        }}
                        type="button"
                      >
                        <Pencil aria-hidden="true" size={14} />
                        Edit
                      </button>
                      {teamUser.is_active ? (
                        <button
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                          onClick={() => setPendingDeactivation(teamUser)}
                          type="button"
                        >
                          <X aria-hidden="true" size={14} />
                          Deactivate
                        </button>
                      ) : (
                        <button
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
                          disabled={updateMutation.isPending}
                          onClick={() => void activateUser(teamUser)}
                          type="button"
                        >
                          <Check aria-hidden="true" size={14} />
                          Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {isDrawerOpen && (
        <UserFormDrawer
          enabledModules={enabledModules}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) {
              setIsDrawerOpen(false)
              setFormUser(null)
            }
          }}
          onSubmit={submitUser}
          user={formUser}
        />
      )}

      {pendingDeactivation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="user-deactivation-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="alertdialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="user-deactivation-title"
            >
              Deactivate {fullName(pendingDeactivation)}?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              They will no longer be able to access this company.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={deactivateMutation.isPending}
                onClick={() => setPendingDeactivation(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-700 dark:hover:bg-rose-600"
                disabled={deactivateMutation.isPending}
                onClick={() =>
                  deactivateMutation.mutate(pendingDeactivation.id)
                }
                type="button"
              >
                {deactivateMutation.isPending ? 'Deactivating…' : 'Deactivate'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

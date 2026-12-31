import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { X } from 'lucide-react'
import { z } from 'zod'
import { moduleRegistry } from '../../lib/modules'
import type { ModuleCode, UserRole } from '../../types/api'
import type {
  CompanyUser,
  CompanyUserPayload,
} from './settingsApi'

const userSchema = z
  .object({
    username: z.string().trim().min(1, 'Enter a username.'),
    email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
    first_name: z.string(),
    last_name: z.string(),
    password: z.string(),
    role: z.enum(['ADMIN', 'STAFF']),
    is_active: z.boolean(),
    allowed_modules: z.array(
      z.enum([
        'INVENTORY',
        'PARTIES',
        'BILLING',
        'SHIPPING',
        'ACCOUNTING',
        'REPORTS',
      ]),
    ),
  })

type UserFormValues = z.infer<typeof userSchema>

interface UserFormDrawerProps {
  user: CompanyUser | null
  enabledModules: ModuleCode[]
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: CompanyUserPayload) => Promise<void>
}

const defaultStaffModules: ModuleCode[] = [
  'INVENTORY',
  'PARTIES',
  'SHIPPING',
]
const restrictedStaffModules = new Set<ModuleCode>(['ACCOUNTING', 'REPORTS'])

function getDefaults(
  user: CompanyUser | null,
  enabledModules: ModuleCode[],
): UserFormValues {
  return {
    username: user?.username ?? '',
    email: user?.email ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    password: '',
    role: user?.role ?? 'STAFF',
    is_active: user?.is_active ?? true,
    allowed_modules: user
      ? user.allowed_modules.filter(
          (code) =>
            enabledModules.includes(code) && !restrictedStaffModules.has(code),
        )
      : defaultStaffModules.filter((code) => enabledModules.includes(code)),
  }
}

export function UserFormDrawer({
  user,
  enabledModules,
  isSaving,
  onClose,
  onSubmit,
}: UserFormDrawerProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: getDefaults(user, enabledModules),
  })

  useEffect(() => {
    reset(getDefaults(user, enabledModules))
  }, [enabledModules, reset, user])

  const role = watch('role')
  const fieldClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
  const labelClass =
    'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

  const submitForm = handleSubmit(async (values) => {
    if (!user && !values.password.trim()) {
      setError('password', {
        type: 'required',
        message: 'Enter a password.',
      })
      return
    }

    const payload: CompanyUserPayload = {
      username: values.username.trim(),
      email: values.email.trim(),
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
      role: values.role as UserRole,
      is_active: values.is_active,
      ...(values.password.trim() ? { password: values.password } : {}),
      ...(values.role === 'STAFF'
        ? {
            allowed_modules: values.allowed_modules.filter(
              (code) =>
                enabledModules.includes(code) &&
                !restrictedStaffModules.has(code),
            ),
          }
        : {}),
    }
    await onSubmit(payload)
  })

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close user form"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="user-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="user-drawer-title"
            >
              {user ? 'Edit team member' : 'Add team member'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Access is limited to this company.
            </p>
          </div>
          <button
            aria-label="Close user form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitForm}>
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="user-first-name">First name</label>
                <input id="user-first-name" className={fieldClass} {...register('first_name')} />
              </div>
              <div>
                <label className={labelClass} htmlFor="user-last-name">Last name</label>
                <input id="user-last-name" className={fieldClass} {...register('last_name')} />
              </div>
              <div>
                <label className={labelClass} htmlFor="user-username">Username</label>
                <input id="user-username" className={fieldClass} autoComplete="username" {...register('username')} />
                {errors.username && (
                  <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                    {errors.username.message}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="user-email">Email</label>
                <input id="user-email" className={fieldClass} type="email" {...register('email')} />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                    {errors.email.message}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="user-password">
                  Password {user && <span className="font-normal text-slate-500 dark:text-[#9CA3AF]">(leave blank to keep current)</span>}
                </label>
                <input
                  id="user-password"
                  className={fieldClass}
                  autoComplete="new-password"
                  required={!user}
                  type="password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                    {errors.password.message}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="user-role">Role</label>
                <select id="user-role" className={fieldClass} {...register('role')}>
                  <option value="ADMIN">Company Admin</option>
                  <option value="STAFF">Staff</option>
                </select>
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700 dark:text-[#E5E7EB]">
                <input
                  className="size-4 accent-slate-900 dark:accent-blue-500"
                  type="checkbox"
                  {...register('is_active')}
                />
                Active
              </label>
            </div>

            {role === 'STAFF' && (
              <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-[#343942]">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                    Module Permissions
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                    Choose the enabled company modules this staff member can use.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {enabledModules
                    .filter((code) => !restrictedStaffModules.has(code))
                    .map((code) => (
                      <label
                        className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2.5 text-sm text-slate-700 dark:border-[#343942] dark:text-[#E5E7EB]"
                        key={code}
                      >
                        <input
                          className="size-4 accent-slate-900 dark:accent-blue-500"
                          type="checkbox"
                          value={code}
                          {...register('allowed_modules')}
                        />
                        {moduleRegistry[code].label}
                      </label>
                    ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                  Accounting &amp; Financial Reports are restricted to Company Admins.
                </p>
              </section>
            )}
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? 'Saving…' : user ? 'Save changes' : 'Create user'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

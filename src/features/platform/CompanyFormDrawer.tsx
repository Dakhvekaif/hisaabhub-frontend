import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { X } from 'lucide-react'
import { z } from 'zod'
import { moduleRegistry } from '../../lib/modules'
import type { ModuleCode } from '../../types/api'
import type {
  CompanyPayload,
  PlatformCompany,
} from './platformApi'

const companySchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a company name.'),
    slug: z.string().trim(),
    email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
    phone: z.string(),
    address: z.string(),
    low_stock_alert_email: z.union([
      z.literal(''),
      z.email('Enter a valid email address.'),
    ]),
    is_gst_registered: z.boolean(),
    gstin: z.string(),
    pan_number: z.string(),
    state_code: z.string(),
    enabled_modules: z.array(z.enum([
      'INVENTORY',
      'PARTIES',
      'BILLING',
      'SHIPPING',
      'ACCOUNTING',
      'REPORTS',
    ] as const)),
    subscription_expires_at: z.union([
      z.literal(''),
      z.iso.date('Use YYYY-MM-DD format.'),
    ]),
    create_admin: z.boolean(),
    admin_username: z.string(),
    admin_password: z.string(),
    admin_email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
    admin_first_name: z.string(),
    admin_last_name: z.string(),
    logo: z.custom<File | null>(
      (value) => value === null || value instanceof File,
    ),
  })
  .superRefine((values, context) => {
    if (!values.create_admin) return
    for (const [field, label] of [
      ['admin_username', 'Enter an admin username.'],
      ['admin_password', 'Enter an admin password.'],
      ['admin_email', 'Enter an admin email address.'],
    ] as const) {
      if (!values[field].trim()) {
        context.addIssue({
          code: 'custom',
          message: label,
          path: [field],
        })
      }
    }
  })

type CompanyFormValues = z.infer<typeof companySchema>

interface CompanyFormDrawerProps {
  company: PlatformCompany | null
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: CompanyPayload, logo: File | null) => Promise<void>
}

const moduleCodes = Object.keys(moduleRegistry) as ModuleCode[]

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function getDefaults(company: PlatformCompany | null): CompanyFormValues {
  return {
    name: company?.name ?? '',
    slug: company?.slug ?? '',
    email: company?.email ?? '',
    phone: company?.phone ?? '',
    address: company?.address ?? '',
    low_stock_alert_email: company?.low_stock_alert_email ?? '',
    is_gst_registered: company?.is_gst_registered ?? false,
    gstin: company?.gstin ?? '',
    pan_number: company?.pan_number ?? '',
    state_code: company?.state_code ?? '',
    enabled_modules: company?.enabled_modules ?? [],
    subscription_expires_at:
      company?.subscription_expires_at?.slice(0, 10) ?? '',
    create_admin: false,
    admin_username: '',
    admin_password: '',
    admin_email: '',
    admin_first_name: '',
    admin_last_name: '',
    logo: null,
  }
}

export function CompanyFormDrawer({
  company,
  isSaving,
  onClose,
  onSubmit,
}: CompanyFormDrawerProps) {
  const [adminSectionOpen, setAdminSectionOpen] = useState(false)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    defaultValues: getDefaults(company),
  })
  const [manuallyEditedSlug, setManuallyEditedSlug] = useState(false)

  useEffect(() => {
    reset(getDefaults(company))
    setAdminSectionOpen(false)
    setManuallyEditedSlug(false)
  }, [company, reset])

  const name = watch('name')
  const logo = watch('logo')
  const [localLogoPreview, setLocalLogoPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!company && !manuallyEditedSlug) {
      setValue('slug', toSlug(name), { shouldValidate: true })
    }
  }, [company, manuallyEditedSlug, name, setValue])

  useEffect(() => {
    if (!logo) {
      setLocalLogoPreview(null)
      return
    }

    const previewUrl = URL.createObjectURL(logo)
    setLocalLogoPreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [logo])

  const logoPreview = localLogoPreview ?? company?.logo ?? null

  const submitForm = handleSubmit(async (values) => {
    const payload: CompanyPayload = {
      name: values.name.trim(),
      slug: values.slug.trim() || toSlug(values.name),
      email: values.email.trim(),
      phone: values.phone.trim(),
      address: values.address.trim(),
      low_stock_alert_email: values.low_stock_alert_email.trim(),
      is_gst_registered: values.is_gst_registered,
      gstin: values.is_gst_registered ? values.gstin.trim() : '',
      pan_number: values.pan_number.trim(),
      state_code: values.state_code.trim(),
      enabled_modules: values.enabled_modules,
      subscription_expires_at: values.subscription_expires_at || null,
      ...(values.create_admin && !company
        ? {
            admin_username: values.admin_username.trim(),
            admin_password: values.admin_password,
            admin_email: values.admin_email.trim(),
            admin_first_name: values.admin_first_name.trim(),
            admin_last_name: values.admin_last_name.trim(),
          }
        : {}),
    }
    await onSubmit(payload, values.logo)
  })

  const fieldClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
  const labelClass =
    'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

  function fieldError(field: keyof CompanyFormValues) {
    const message = errors[field]?.message
    return message ? (
      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{message}</p>
    ) : null
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close company form"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="company-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="company-drawer-title"
            >
              {company ? 'Edit company' : 'Onboard company'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Company details, access modules, and subscription.
            </p>
          </div>
          <button
            aria-label="Close company form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitForm}>
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Company Profile
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="company-name">Company name</label>
                  <input id="company-name" className={fieldClass} {...register('name')} />
                  {fieldError('name')}
                </div>
                <div>
                  <label className={labelClass} htmlFor="company-slug">Slug</label>
                  <input
                    id="company-slug"
                    className={fieldClass}
                    {...register('slug', {
                      onChange: () => setManuallyEditedSlug(true),
                    })}
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                    Used in company URLs. Suggested from the company name.
                  </p>
                </div>
                <div>
                  <label className={labelClass} htmlFor="company-email">Email</label>
                  <input id="company-email" className={fieldClass} type="email" {...register('email')} />
                  {fieldError('email')}
                </div>
                <div>
                  <label className={labelClass} htmlFor="company-phone">Phone</label>
                  <input id="company-phone" className={fieldClass} {...register('phone')} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="company-address">Address</label>
                  <textarea id="company-address" className={fieldClass} rows={2} {...register('address')} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="low-stock-email">Low-stock alert email</label>
                  <input id="low-stock-email" className={fieldClass} type="email" {...register('low_stock_alert_email')} />
                  {fieldError('low_stock_alert_email')}
                </div>
                <div>
                  <label className={labelClass} htmlFor="company-logo">Company logo</label>
                  <input
                    accept="image/png,image/jpeg"
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-700 dark:text-[#9CA3AF] dark:file:bg-[#2A2E35] dark:file:text-[#E5E7EB]"
                    id="company-logo"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null
                      setValue('logo', file, { shouldDirty: true })
                    }}
                    type="file"
                  />
                </div>
              </div>
              {logoPreview && (
                <img
                  alt="Company logo preview"
                  className="size-14 rounded-md border border-slate-200 object-contain dark:border-[#343942]"
                  src={logoPreview}
                />
              )}
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                  Tax &amp; Compliance
                </h3>
                <label className="mt-3 flex items-center gap-2 text-sm text-slate-700 dark:text-[#E5E7EB]">
                  <input
                    className="size-4 rounded border-slate-300 accent-slate-900 dark:accent-blue-500"
                    type="checkbox"
                    {...register('is_gst_registered')}
                  />
                  GST registered
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {watch('is_gst_registered') && (
                  <div className="sm:col-span-3">
                    <label className={labelClass} htmlFor="company-gstin">GSTIN</label>
                    <input id="company-gstin" className={fieldClass} {...register('gstin')} />
                  </div>
                )}
                <div>
                  <label className={labelClass} htmlFor="company-pan">PAN number</label>
                  <input id="company-pan" className={fieldClass} {...register('pan_number')} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="company-state-code">State code</label>
                  <input id="company-state-code" className={fieldClass} {...register('state_code')} />
                </div>
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Modules &amp; Subscription
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {moduleCodes.map((code) => (
                  <label
                    className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2.5 text-sm text-slate-700 dark:border-[#343942] dark:text-[#E5E7EB]"
                    key={code}
                  >
                    <input
                      className="size-4 rounded border-slate-300 accent-slate-900 dark:accent-blue-500"
                      type="checkbox"
                      value={code}
                      {...register('enabled_modules')}
                    />
                    {moduleRegistry[code].label}
                  </label>
                ))}
              </div>
              <div className="max-w-xs">
                <label className={labelClass} htmlFor="subscription-expiry">
                  Subscription expiry
                </label>
                <input
                  id="subscription-expiry"
                  className={fieldClass}
                  type="date"
                  {...register('subscription_expires_at')}
                />
                {fieldError('subscription_expires_at')}
              </div>
            </section>

            {!company && (
              <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
                <button
                  aria-expanded={adminSectionOpen}
                  className="flex w-full items-center justify-between text-left"
                  onClick={() => setAdminSectionOpen((isOpen) => !isOpen)}
                  type="button"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                      Initial Company Admin
                    </span>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-[#9CA3AF]">
                      Optional. Add the first company administrator now.
                    </span>
                  </span>
                  <span className="text-sm font-medium text-slate-600 dark:text-[#9CA3AF]">
                    {adminSectionOpen ? 'Hide' : 'Add'}
                  </span>
                </button>
                {adminSectionOpen && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-[#E5E7EB] sm:col-span-2">
                      <input
                        className="size-4 accent-slate-900 dark:accent-blue-500"
                        type="checkbox"
                        {...register('create_admin')}
                      />
                      Create an initial admin
                    </label>
                    {watch('create_admin') && (
                      <>
                        <div>
                          <label className={labelClass} htmlFor="admin-username">Username</label>
                          <input id="admin-username" className={fieldClass} autoComplete="off" {...register('admin_username')} />
                          {fieldError('admin_username')}
                        </div>
                        <div>
                          <label className={labelClass} htmlFor="admin-password">Password</label>
                          <input id="admin-password" className={fieldClass} type="password" autoComplete="new-password" {...register('admin_password')} />
                          {fieldError('admin_password')}
                        </div>
                        <div>
                          <label className={labelClass} htmlFor="admin-email">Email</label>
                          <input id="admin-email" className={fieldClass} type="email" {...register('admin_email')} />
                          {fieldError('admin_email')}
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className={labelClass} htmlFor="admin-first-name">First name</label>
                            <input id="admin-first-name" className={fieldClass} {...register('admin_first_name')} />
                          </div>
                          <div>
                            <label className={labelClass} htmlFor="admin-last-name">Last name</label>
                            <input id="admin-last-name" className={fieldClass} {...register('admin_last_name')} />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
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
              {isSaving ? 'Saving…' : company ? 'Save changes' : 'Create company'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

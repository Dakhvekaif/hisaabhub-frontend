import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { LoaderCircle } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { parseApiError } from '../../lib/format'
import { resolveMediaUrl } from '../../lib/api'
import { useAuth } from '../auth/AuthContext'
import {
  getInvoiceSettings,
  updateInvoiceSettings,
  uploadInvoiceSettingImage,
  type InvoiceSettings,
  type InvoiceSettingsPayload,
} from './settingsApi'

const queryKey = ['invoice-settings'] as const

const invoiceSettingsSchema = z.object({
  company_name: z.string(),
  tagline: z.string(),
  address: z.string(),
  phone: z.string(),
  email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
  gstin: z.string(),
  pan_number: z.string(),
  invoice_prefix: z.string(),
  next_invoice_number: z.number().int().positive(
    'Enter an invoice number greater than zero.',
  ),
  bank_name: z.string(),
  account_number: z.string(),
  ifsc_code: z.string(),
  upi_id: z.string(),
  terms_and_conditions: z.string(),
  footer_note: z.string(),
})

type InvoiceSettingsForm = z.infer<typeof invoiceSettingsSchema>

function ReadOnlyInvoiceSettings({
  settings,
  companyName,
  isGstRegistered,
}: {
  settings: InvoiceSettings
  companyName: string
  isGstRegistered: boolean | undefined
}) {
  const rows: Array<[string, string | number]> = [
    ['Company', companyName || '—'],
    ['Invoice company name', settings.company_name || '—'],
    ['Tagline', settings.tagline || '—'],
    ['Address', settings.address || '—'],
    ['Phone', settings.phone || '—'],
    ['Email', settings.email || '—'],
    ['GSTIN', settings.gstin || '—'],
    ['PAN number', settings.pan_number || '—'],
    ['Invoice prefix', settings.invoice_prefix || '—'],
    ['Next invoice number', settings.next_invoice_number],
    ['Bank name', settings.bank_name || '—'],
    ['Account number', settings.account_number || '—'],
    ['IFSC code', settings.ifsc_code || '—'],
    ['UPI ID', settings.upi_id || '—'],
    ['Terms and conditions', settings.terms_and_conditions || '—'],
    ['Footer note', settings.footer_note || '—'],
  ]

  return (
    <div className="space-y-5">
      <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
        Invoice settings are read-only. Contact a Company Admin to make changes.
      </p>
      {!isGstRegistered && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
          This company is not GST registered. GSTIN and GST tax rows are hidden on generated PDFs.
        </p>
      )}
      <dl className="grid gap-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
              {label}
            </dt>
            <dd className="mt-1 break-words whitespace-pre-wrap text-sm text-slate-900 dark:text-[#E5E7EB]">
              {value}
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
            Company logo
          </dt>
          <dd className="mt-1">
            {settings.logo ? (
              <img
                alt="Company logo"
                className="size-16 rounded-md border border-slate-200 object-contain dark:border-[#343942]"
                src={resolveMediaUrl(settings.logo)}
              />
            ) : (
              <span className="text-sm text-slate-900 dark:text-[#E5E7EB]">
                Not set
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
            Authorized signatory image
          </dt>
          <dd className="mt-1">
            {settings.authorized_signatory_image ? (
              <img
                alt="Authorized signatory"
                className="size-16 rounded-md border border-slate-200 object-contain dark:border-[#343942]"
                src={resolveMediaUrl(settings.authorized_signatory_image)}
              />
            ) : (
              <span className="text-sm text-slate-900 dark:text-[#E5E7EB]">
                Not set
              </span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function getDefaults(settings: InvoiceSettings): InvoiceSettingsForm {
  return {
    company_name: settings.company_name ?? '',
    tagline: settings.tagline ?? '',
    address: settings.address ?? '',
    phone: settings.phone ?? '',
    email: settings.email ?? '',
    gstin: settings.gstin ?? '',
    pan_number: settings.pan_number ?? '',
    invoice_prefix: settings.invoice_prefix ?? '',
    next_invoice_number: settings.next_invoice_number ?? 1,
    bank_name: settings.bank_name ?? '',
    account_number: settings.account_number ?? '',
    ifsc_code: settings.ifsc_code ?? '',
    upi_id: settings.upi_id ?? '',
    terms_and_conditions: settings.terms_and_conditions ?? '',
    footer_note: settings.footer_note ?? '',
  }
}

function getPayload(values: InvoiceSettingsForm): InvoiceSettingsPayload {
  return {
    company_name: values.company_name.trim(),
    tagline: values.tagline.trim(),
    address: values.address.trim(),
    phone: values.phone.trim(),
    email: values.email.trim(),
    gstin: values.gstin.trim(),
    pan_number: values.pan_number.trim(),
    invoice_prefix: values.invoice_prefix.trim(),
    next_invoice_number: values.next_invoice_number,
    bank_name: values.bank_name.trim(),
    account_number: values.account_number.trim(),
    ifsc_code: values.ifsc_code.trim(),
    upi_id: values.upi_id.trim(),
    terms_and_conditions: values.terms_and_conditions.trim(),
    footer_note: values.footer_note.trim(),
  }
}

export function InvoiceSettingsTab() {
  const { user, refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const isCompanyAdmin = Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.role === 'ADMIN',
  )
  const settingsQuery = useQuery({
    queryKey,
    queryFn: getInvoiceSettings,
    enabled: user?.is_superuser === false && user.company !== null,
  })
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [signatoryImageFile, setSignatoryImageFile] = useState<File | null>(
    null,
  )
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [signatoryPreview, setSignatoryPreview] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InvoiceSettingsForm>({
    resolver: zodResolver(invoiceSettingsSchema),
    defaultValues: settingsQuery.data
      ? getDefaults(settingsQuery.data)
      : undefined,
  })

  useEffect(() => {
    if (settingsQuery.data) reset(getDefaults(settingsQuery.data))
  }, [reset, settingsQuery.data])

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview(null)
      return
    }
    const url = URL.createObjectURL(logoFile)
    setLogoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [logoFile])

  useEffect(() => {
    if (!signatoryImageFile) {
      setSignatoryPreview(null)
      return
    }
    const url = URL.createObjectURL(signatoryImageFile)
    setSignatoryPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [signatoryImageFile])

  async function saveSettings(values: InvoiceSettingsForm) {
    try {
      await updateInvoiceSettings(getPayload(values))
      if (logoFile) {
        await uploadInvoiceSettingImage('logo', logoFile)
        await refreshUser()
      }
      if (signatoryImageFile) {
        await uploadInvoiceSettingImage(
          'authorized_signatory_image',
          signatoryImageFile,
        )
      }
      await queryClient.invalidateQueries({ queryKey })
      setLogoFile(null)
      setSignatoryImageFile(null)
      toast.success('Invoice settings saved.')
    } catch (error) {
      await queryClient.invalidateQueries({ queryKey })
      toast.error(parseApiError(error).message)
    }
  }

  const fieldClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
  const labelClass =
    'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

  if (settingsQuery.isLoading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
        <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
        Loading invoice settings…
      </div>
    )
  }

  if (settingsQuery.isError) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
          {parseApiError(settingsQuery.error).message}
        </p>
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          onClick={() => void settingsQuery.refetch()}
          type="button"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!settingsQuery.data) return null

  const settings = settingsQuery.data
  if (!isCompanyAdmin) {
    return (
      <ReadOnlyInvoiceSettings
        companyName={user?.company?.name ?? ''}
        isGstRegistered={user?.company?.is_gst_registered}
        settings={settings}
      />
    )
  }

  const imagePreviewClass =
    'mt-2 size-16 rounded-md border border-slate-200 object-contain dark:border-[#343942]'

  return (
    <form
      className="space-y-6"
      onSubmit={handleSubmit(saveSettings)}
    >
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Company &amp; Invoice Details
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
            Company identity and contact information printed on invoices.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="invoice-company-name">Company name</label>
            <input id="invoice-company-name" className={fieldClass} {...register('company_name')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-tagline">Tagline</label>
            <input id="invoice-tagline" className={fieldClass} {...register('tagline')} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="invoice-address">Address</label>
            <textarea id="invoice-address" className={fieldClass} rows={2} {...register('address')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-phone">Phone</label>
            <input id="invoice-phone" className={fieldClass} {...register('phone')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-email">Email</label>
            <input id="invoice-email" className={fieldClass} type="email" {...register('email')} />
            {errors.email && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.email.message}</p>}
          </div>
          <div>
            <p className={labelClass}>Company logo <span className="font-normal text-slate-500 dark:text-[#9CA3AF]">(optional)</span></p>
            {isCompanyAdmin ? (
              <input
                accept="image/png,image/jpeg"
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-700 dark:text-[#9CA3AF] dark:file:bg-[#2A2E35] dark:file:text-[#E5E7EB]"
                onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
                type="file"
              />
            ) : settings.logo ? (
              <img alt="Company logo" className={imagePreviewClass} src={resolveMediaUrl(settings.logo)} />
            ) : <p className="text-sm text-slate-500 dark:text-[#9CA3AF]">Not set</p>}
            {(logoPreview || (isCompanyAdmin && settings.logo)) && (
              <img
                alt="Company logo preview"
                className={imagePreviewClass}
                src={logoPreview ?? resolveMediaUrl(settings.logo)}
              />
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Tax &amp; Compliance
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
            GSTIN and PAN are optional.
          </p>
        </div>
        {user?.company?.is_gst_registered === false && (
          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
            This company is not GST registered. GSTIN and GST tax rows are hidden on generated PDFs.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="invoice-gstin">
              GSTIN <span className="font-normal text-slate-500 dark:text-[#9CA3AF]">(optional)</span>
            </label>
            <input id="invoice-gstin" className={fieldClass} {...register('gstin')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-pan">PAN number</label>
            <input id="invoice-pan" className={fieldClass} {...register('pan_number')} />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
          Invoice Numbering
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="invoice-prefix">Invoice prefix</label>
            <input id="invoice-prefix" className={fieldClass} {...register('invoice_prefix')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="next-invoice-number">Next invoice number</label>
            <input
              id="next-invoice-number"
              className={fieldClass}
              min={1}
              type="number"
              {...register('next_invoice_number', {
                valueAsNumber: true,
              })}
            />
            {errors.next_invoice_number && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.next_invoice_number.message}</p>}
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
          Payment Details
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="invoice-bank-name">Bank name</label>
            <input id="invoice-bank-name" className={fieldClass} {...register('bank_name')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-account-number">Account number</label>
            <input id="invoice-account-number" className={fieldClass} {...register('account_number')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-ifsc">IFSC code</label>
            <input id="invoice-ifsc" className={fieldClass} {...register('ifsc_code')} />
          </div>
          <div>
            <label className={labelClass} htmlFor="invoice-upi-id">UPI ID</label>
            <input id="invoice-upi-id" className={fieldClass} {...register('upi_id')} />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
          Invoice Footer
        </h3>
        <div>
          <label className={labelClass} htmlFor="invoice-terms">Terms and conditions</label>
          <textarea id="invoice-terms" className={fieldClass} rows={3} {...register('terms_and_conditions')} />
        </div>
        <div>
          <label className={labelClass} htmlFor="invoice-footer-note">Footer note</label>
          <textarea id="invoice-footer-note" className={fieldClass} rows={2} {...register('footer_note')} />
        </div>
        <div>
          <p className={labelClass}>Authorized signatory image</p>
          {isCompanyAdmin ? (
            <input
              accept="image/png,image/jpeg"
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-700 dark:text-[#9CA3AF] dark:file:bg-[#2A2E35] dark:file:text-[#E5E7EB]"
              onChange={(event) =>
                setSignatoryImageFile(event.target.files?.[0] ?? null)
              }
              type="file"
            />
          ) : settings.authorized_signatory_image ? (
            <img
              alt="Authorized signatory"
              className={imagePreviewClass}
              src={resolveMediaUrl(settings.authorized_signatory_image)}
            />
          ) : <p className="text-sm text-slate-500 dark:text-[#9CA3AF]">Not set</p>}
          {(signatoryPreview ||
            (isCompanyAdmin && settings.authorized_signatory_image)) && (
            <img
              alt="Authorized signatory preview"
              className={imagePreviewClass}
              src={
                signatoryPreview ??
                resolveMediaUrl(settings.authorized_signatory_image)
              }
            />
          )}
        </div>
      </section>

      {isCompanyAdmin && (
        <footer className="flex justify-end border-t border-slate-200 pt-4 dark:border-[#343942]">
          <button
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Saving…' : 'Save invoice settings'}
          </button>
        </footer>
      )}
    </form>
  )
}

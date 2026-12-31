import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm, type FieldPath } from 'react-hook-form'
import { X } from 'lucide-react'
import { z } from 'zod'
import { parseApiError } from '../../lib/format'
import { hasModuleAccess } from '../../lib/modules'
import { useAuth } from '../auth/AuthContext'
import { toast } from 'sonner'
import {
  deliveryStatuses,
  invalidateShipmentQueries,
  saveInvoiceShipment,
  type Shipment,
  type ShipmentPayload,
} from './shippingApi'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function getTodayInIndia(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

const shipmentFormSchema = z.object({
  shipping_company: z
    .string()
    .trim()
    .min(1, 'Enter a shipping company.')
    .max(150, 'Shipping company must be 150 characters or fewer.'),
  tracking_number: z.string().max(120, 'Tracking number must be 120 characters or fewer.'),
  tracking_url: z
    .string()
    .trim()
    .max(200, 'Tracking URL must be 200 characters or fewer.')
    .refine((value) => value === '' || isHttpUrl(value), 'Enter a valid http:// or https:// URL.'),
  dispatch_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date in YYYY-MM-DD format.')
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`)
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    }, 'Enter a valid date.'),
  delivery_status: z.enum(deliveryStatuses),
  recipient_name: z.string().max(200, 'Recipient name must be 200 characters or fewer.'),
  recipient_phone: z.string().max(30, 'Phone number must be 30 characters or fewer.'),
  shipping_address: z.string(),
})

type ShipmentFormInput = z.input<typeof shipmentFormSchema>
type ShipmentFormValues = z.output<typeof shipmentFormSchema>

const formFieldNames = new Set([
  'shipping_company',
  'tracking_number',
  'tracking_url',
  'dispatch_date',
  'delivery_status',
  'recipient_name',
  'recipient_phone',
  'shipping_address',
])

function getDefaults(shipment: Shipment | null): ShipmentFormInput {
  return {
    shipping_company: shipment?.shipping_company ?? '',
    tracking_number: shipment?.tracking_number ?? '',
    tracking_url: shipment?.tracking_url ?? '',
    dispatch_date: shipment?.dispatch_date ?? getTodayInIndia(),
    delivery_status: shipment?.delivery_status ?? 'PENDING',
    recipient_name: shipment?.recipient_name ?? '',
    recipient_phone: shipment?.recipient_phone ?? '',
    shipping_address: shipment?.shipping_address ?? '',
  }
}

function getErrorMessage(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    const messages = value.filter((item): item is string => typeof item === 'string')
    return messages.length > 0 ? messages.join(' ') : undefined
  }
  return undefined
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
      {message}
    </p>
  )
}

export function ShipmentFormDrawer({
  invoiceId,
  shipment,
  onClose,
}: {
  invoiceId: number
  shipment: Shipment | null
  onClose: () => void
}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canAccessShipping = hasModuleAccess(user, 'SHIPPING')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ShipmentFormInput, unknown, ShipmentFormValues>({
    resolver: zodResolver(shipmentFormSchema),
    defaultValues: getDefaults(shipment),
  })

  useEffect(() => {
    reset(getDefaults(shipment))
    setSubmitError(null)
  }, [reset, shipment])

  const saveMutation = useMutation({
    mutationFn: (payload: ShipmentPayload) => saveInvoiceShipment(invoiceId, payload),
    onSuccess: async () => {
      await invalidateShipmentQueries(queryClient, invoiceId)
      toast.success('Shipment saved.')
      onClose()
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!canAccessShipping) return null

  const submitForm = handleSubmit(async (values) => {
    setSubmitError(null)
    const payload: ShipmentPayload = {
      shipping_company: values.shipping_company,
      delivery_status: values.delivery_status,
      dispatch_date: values.dispatch_date,
      ...(values.tracking_number.trim()
        ? { tracking_number: values.tracking_number.trim() }
        : {}),
      ...(values.tracking_url.trim()
        ? { tracking_url: values.tracking_url.trim() }
        : {}),
      ...(values.recipient_name.trim()
        ? { recipient_name: values.recipient_name.trim() }
        : {}),
      ...(values.recipient_phone.trim()
        ? { recipient_phone: values.recipient_phone.trim() }
        : {}),
      ...(values.shipping_address.trim()
        ? { shipping_address: values.shipping_address.trim() }
        : {}),
    }

    try {
      await saveMutation.mutateAsync(payload)
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return

      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<ShipmentFormInput>, {
            type: 'server',
            message,
          })
        }
      }
    }
  })

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close shipment form"
        className="absolute inset-0 cursor-default"
        disabled={saveMutation.isPending}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="shipment-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="shipment-drawer-title"
            >
              {shipment ? 'Update shipment' : 'Attach shipment'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Add courier and delivery tracking details.
            </p>
          </div>
          <button
            aria-label="Close shipment form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={saveMutation.isPending}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitForm}>
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {submitError && (
              <p
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                role="alert"
              >
                {submitError}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="shipment-company">Shipping company</label>
                <input
                  autoComplete="organization"
                  className={fieldClass}
                  id="shipment-company"
                  maxLength={150}
                  {...register('shipping_company')}
                />
                <FieldError message={errors.shipping_company?.message} />
              </div>
              <div>
                <label className={labelClass} htmlFor="shipment-tracking-number">Tracking number</label>
                <input
                  autoComplete="off"
                  className={`${fieldClass} font-mono`}
                  id="shipment-tracking-number"
                  maxLength={120}
                  {...register('tracking_number')}
                />
                <FieldError message={errors.tracking_number?.message} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="shipment-tracking-url">Tracking URL</label>
                <input
                  autoComplete="url"
                  className={fieldClass}
                  id="shipment-tracking-url"
                  maxLength={200}
                  placeholder="https://"
                  type="url"
                  {...register('tracking_url')}
                />
                <FieldError message={errors.tracking_url?.message} />
              </div>
              <div>
                <label className={labelClass} htmlFor="shipment-dispatch-date">Dispatch date</label>
                <input
                  className={fieldClass}
                  id="shipment-dispatch-date"
                  type="date"
                  {...register('dispatch_date')}
                />
                <FieldError message={errors.dispatch_date?.message} />
              </div>
              <div>
                <label className={labelClass} htmlFor="shipment-delivery-status">Delivery status</label>
                <select
                  className={fieldClass}
                  id="shipment-delivery-status"
                  {...register('delivery_status')}
                >
                  {deliveryStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
                <FieldError message={errors.delivery_status?.message} />
              </div>
            </div>

            <details className="rounded-md border border-slate-200 p-4 dark:border-[#343942]">
              <summary className="cursor-pointer text-sm font-medium text-slate-800 dark:text-[#E5E7EB]">
                Recipient &amp; Address Override
              </summary>
              <p className="mt-2 text-xs text-slate-500 dark:text-[#9CA3AF]">
                Leave fields blank to use the customer details saved with the invoice.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="shipment-recipient-name">Recipient name</label>
                  <input
                    className={fieldClass}
                    id="shipment-recipient-name"
                    maxLength={200}
                    {...register('recipient_name')}
                  />
                  <FieldError message={errors.recipient_name?.message} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="shipment-recipient-phone">Recipient phone</label>
                  <input
                    autoComplete="tel"
                    className={fieldClass}
                    id="shipment-recipient-phone"
                    maxLength={30}
                    {...register('recipient_phone')}
                  />
                  <FieldError message={errors.recipient_phone?.message} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="shipment-address">Shipping address</label>
                  <textarea
                    className={fieldClass}
                    id="shipment-address"
                    rows={3}
                    {...register('shipping_address')}
                  />
                  <FieldError message={errors.shipping_address?.message} />
                </div>
              </div>
            </details>
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={saveMutation.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={saveMutation.isPending}
              type="submit"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save shipment'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

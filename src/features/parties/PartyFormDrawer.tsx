import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { X } from 'lucide-react'
import { z } from 'zod'
import { parseApiError } from '../../lib/format'
import type {
  Party,
  PartyPayload,
  PartyType,
} from './partiesApi'

const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const decimalPattern = /^-?\d{0,12}(?:\.\d{0,2})?$/

const partyFormSchema = z.object({
  party_type: z.enum(['CUSTOMER', 'VENDOR', 'BOTH']),
  name: z.string().trim().min(1, 'Enter a name.').max(200),
  phone: z.string().max(30, 'Phone number must be 30 characters or fewer.'),
  email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
  gstin: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => value === '' || gstinPattern.test(value), {
      message: 'Enter a valid 15-character Indian GSTIN.',
    }),
  billing_address: z.string(),
  shipping_address: z.string(),
  payment_terms_days: z
    .string()
    .regex(/^\d+$/, 'Enter a whole number of days.')
    .refine(
      (value) => Number(value) <= 4294967295,
      'Payment terms exceed the allowed limit.',
    )
    .transform(Number),
  credit_limit: z
    .string()
    .refine(
      (value) => value === '' || decimalPattern.test(value),
      'Enter a valid amount with up to 2 decimal places.',
    ),
  opening_balance: z
    .string()
    .refine((value) => value.trim() !== '', 'Enter an opening balance.')
    .regex(decimalPattern, 'Enter a valid amount with up to 2 decimal places.'),
  opening_balance_type: z.enum(['DR', 'CR']),
})

type PartyFormInput = z.input<typeof partyFormSchema>
type PartyFormValues = z.output<typeof partyFormSchema>

interface PartyFormDrawerProps {
  party: Party | null
  initialPartyType: Exclude<PartyType, 'BOTH'>
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: PartyPayload) => Promise<void>
}

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

function getDefaults(
  party: Party | null,
  initialPartyType: Exclude<PartyType, 'BOTH'>,
): PartyFormInput {
  return {
    party_type: party?.party_type ?? initialPartyType,
    name: party?.name ?? '',
    phone: party?.phone ?? '',
    email: party?.email ?? '',
    gstin: party?.gstin ?? '',
    billing_address: party?.billing_address ?? '',
    shipping_address: party?.shipping_address ?? '',
    payment_terms_days: String(party?.payment_terms_days ?? 30),
    credit_limit: party?.credit_limit ?? '',
    opening_balance: party?.opening_balance ?? '0.00',
    opening_balance_type:
      party?.opening_balance_type ??
      (initialPartyType === 'CUSTOMER' ? 'DR' : 'CR'),
  }
}

function getErrorMessage(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    const messages = value.filter(
      (item): item is string => typeof item === 'string',
    )
    return messages.length > 0 ? messages.join(' ') : undefined
  }
  return undefined
}

const formFieldNames = new Set([
  'party_type',
  'name',
  'phone',
  'email',
  'gstin',
  'billing_address',
  'shipping_address',
  'payment_terms_days',
  'credit_limit',
  'opening_balance',
  'opening_balance_type',
])

export function PartyFormDrawer({
  party,
  initialPartyType,
  isSaving,
  onClose,
  onSubmit,
}: PartyFormDrawerProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PartyFormInput, unknown, PartyFormValues>({
    resolver: zodResolver(partyFormSchema),
    defaultValues: getDefaults(party, initialPartyType),
  })
  const [sameAsBilling, setSameAsBilling] = useState(
    Boolean(party && party.billing_address === party.shipping_address),
  )
  const [submitError, setSubmitError] = useState<string | null>(null)
  const openingTypeManuallyEdited = useRef(false)
  const partyType = watch('party_type')
  const billingAddress = watch('billing_address')

  useEffect(() => {
    reset(getDefaults(party, initialPartyType))
    setSameAsBilling(
      Boolean(party && party.billing_address === party.shipping_address),
    )
    setSubmitError(null)
    openingTypeManuallyEdited.current = false
  }, [initialPartyType, party, reset])

  useEffect(() => {
    if (sameAsBilling) {
      setValue('shipping_address', billingAddress, { shouldDirty: true })
    }
  }, [billingAddress, sameAsBilling, setValue])

  const submitForm = handleSubmit(async (values) => {
    setSubmitError(null)
    const payload: PartyPayload = {
      name: values.name,
      party_type: values.party_type,
      phone: values.phone.trim(),
      email: values.email.trim(),
      gstin: values.gstin,
      billing_address: values.billing_address,
      shipping_address: values.shipping_address,
      payment_terms_days: values.payment_terms_days,
      opening_balance: values.opening_balance,
      opening_balance_type: values.opening_balance_type,
      ...(values.party_type === 'VENDOR'
        ? party?.credit_limit != null
          ? { credit_limit: null }
          : {}
        : { credit_limit: values.credit_limit === '' ? null : values.credit_limit }),
    }

    try {
      await onSubmit(payload)
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return

      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<PartyFormInput>, {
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
        aria-label="Close party form"
        className="absolute inset-0 cursor-default"
        disabled={isSaving}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="party-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="party-drawer-title"
            >
              {party ? 'Edit party' : `Add ${initialPartyType === 'CUSTOMER' ? 'customer' : 'vendor'}`}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Keep contact, tax, and opening balance details up to date.
            </p>
          </div>
          <button
            aria-label="Close party form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitForm}>
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {submitError && (
              <p
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                role="alert"
              >
                {submitError}
              </p>
            )}

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Basic information
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="party-type">Party type</label>
                  <select
                    className={fieldClass}
                    id="party-type"
                    {...register('party_type', {
                      onChange: (event) => {
                        if (
                          !party &&
                          !openingTypeManuallyEdited.current &&
                          event.target.value !== 'BOTH'
                        ) {
                          setValue(
                            'opening_balance_type',
                            event.target.value === 'CUSTOMER' ? 'DR' : 'CR',
                            { shouldDirty: true },
                          )
                        }
                      },
                    })}
                  >
                    <option value="CUSTOMER">Customer</option>
                    <option value="VENDOR">Vendor</option>
                    {party && <option value="BOTH">Customer &amp; Vendor</option>}
                  </select>
                  {errors.party_type && (
                    <FieldError message={errors.party_type.message} />
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="party-name">Name</label>
                  <input
                    autoComplete="organization"
                    className={fieldClass}
                    id="party-name"
                    {...register('name')}
                  />
                  {errors.name && <FieldError message={errors.name.message} />}
                </div>
                <div>
                  <label className={labelClass} htmlFor="party-phone">Phone</label>
                  <input
                    autoComplete="tel"
                    className={fieldClass}
                    id="party-phone"
                    type="tel"
                    {...register('phone')}
                  />
                  {errors.phone && <FieldError message={errors.phone.message} />}
                </div>
                <div>
                  <label className={labelClass} htmlFor="party-email">Email</label>
                  <input
                    autoComplete="email"
                    className={fieldClass}
                    id="party-email"
                    type="email"
                    {...register('email')}
                  />
                  {errors.email && <FieldError message={errors.email.message} />}
                </div>
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Tax &amp; addresses
              </h3>
              <div>
                <label className={labelClass} htmlFor="party-gstin">GSTIN</label>
                <input
                  autoCapitalize="characters"
                  className={`${fieldClass} font-mono uppercase`}
                  id="party-gstin"
                  maxLength={15}
                  {...register('gstin', {
                    onChange: (event) => {
                      event.target.value = event.target.value.toUpperCase()
                    },
                  })}
                />
                {errors.gstin && <FieldError message={errors.gstin.message} />}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="party-billing-address">
                    Billing address
                  </label>
                  <textarea
                    className={fieldClass}
                    id="party-billing-address"
                    rows={3}
                    {...register('billing_address')}
                  />
                  {errors.billing_address && (
                    <FieldError message={errors.billing_address.message} />
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="party-shipping-address">
                    Shipping address
                  </label>
                  <textarea
                    className={fieldClass}
                    id="party-shipping-address"
                    disabled={sameAsBilling}
                    rows={3}
                    {...register('shipping_address')}
                  />
                  {errors.shipping_address && (
                    <FieldError message={errors.shipping_address.message} />
                  )}
                  <label className="mt-2 inline-flex items-center gap-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
                    <input
                      checked={sameAsBilling}
                      className="size-4 accent-slate-900 dark:accent-blue-500"
                      onChange={(event) => {
                        const checked = event.target.checked
                        setSameAsBilling(checked)
                        if (checked) {
                          setValue('shipping_address', billingAddress, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                      }}
                      type="checkbox"
                    />
                    Same as billing address
                  </label>
                </div>
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Commercial &amp; opening balance
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="party-terms">
                    Payment terms (days)
                  </label>
                  <input
                    className={`${fieldClass} tabular-nums`}
                    id="party-terms"
                    inputMode="numeric"
                    {...register('payment_terms_days')}
                  />
                  {errors.payment_terms_days && (
                    <FieldError message={errors.payment_terms_days.message} />
                  )}
                </div>
                {partyType !== 'VENDOR' && (
                  <div>
                    <label className={labelClass} htmlFor="party-credit-limit">
                      Credit limit
                    </label>
                    <input
                      className={`${fieldClass} tabular-nums`}
                      id="party-credit-limit"
                      inputMode="decimal"
                      {...register('credit_limit')}
                    />
                    {errors.credit_limit && (
                      <FieldError message={errors.credit_limit.message} />
                    )}
                  </div>
                )}
                <div>
                  <label className={labelClass} htmlFor="party-opening-balance">
                    Opening balance
                  </label>
                  <input
                    className={`${fieldClass} tabular-nums`}
                    id="party-opening-balance"
                    inputMode="decimal"
                    {...register('opening_balance')}
                  />
                  {errors.opening_balance && (
                    <FieldError message={errors.opening_balance.message} />
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="party-opening-type">
                    Balance type
                  </label>
                  <select
                    className={fieldClass}
                    id="party-opening-type"
                    {...register('opening_balance_type', {
                      onChange: () => {
                        openingTypeManuallyEdited.current = true
                      },
                    })}
                  >
                    <option value="DR">Debit (DR)</option>
                    <option value="CR">Credit (CR)</option>
                  </select>
                  {errors.opening_balance_type && (
                    <FieldError message={errors.opening_balance_type.message} />
                  )}
                </div>
              </div>
            </section>
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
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
              {isSaving ? 'Saving…' : party ? 'Save changes' : 'Create party'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
      {message}
    </p>
  )
}

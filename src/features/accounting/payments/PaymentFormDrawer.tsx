import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, type FieldPath } from 'react-hook-form'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { useAccountingDropdowns } from '../useAccountingDropdowns'
import {
  createPayment,
  listOpenPurchaseBills,
  listOpenSalesInvoices,
  listPaymentParties,
  type PaymentPayload,
  type PaymentType,
} from './paymentsApi'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const paymentFormSchema = z.object({
  payment_type: z.enum(['RECEIPT_FROM_CUSTOMER', 'PAYMENT_TO_VENDOR']),
  party: z.string().regex(/^[1-9]\d*$/, 'Choose a customer or vendor.'),
  sales_invoice: z.string(),
  purchase_bill: z.string(),
  payment_ledger: z.string().regex(/^[1-9]\d*$/, 'Choose a cash or bank account.'),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{0,2})?$/, 'Enter a positive amount with up to 2 decimal places.')
    .refine((value) => Number(value) > 0, 'Amount must be greater than zero.'),
  payment_date: z.iso.date('Enter a valid payment date.'),
  reference_no: z.string().max(120, 'Reference must be 120 characters or fewer.'),
  notes: z.string(),
})

type PaymentFormInput = z.input<typeof paymentFormSchema>
type PaymentFormValues = z.output<typeof paymentFormSchema>

export interface PaymentFormInitialValues {
  payment_type?: PaymentType
  party?: number
  partyName?: string
  sales_invoice?: number
  salesInvoiceNo?: string | null
  purchase_bill?: number
  suggestedAmount?: number
  lockInvoice?: boolean
}

interface PaymentFormDrawerProps {
  initialValues?: PaymentFormInitialValues
  onClose: () => void
}

function getTodayInIndia(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) =>
    parts.find((value) => value.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function getDefaults(initialValues?: PaymentFormInitialValues): PaymentFormInput {
  return {
    payment_type: initialValues?.payment_type ?? 'RECEIPT_FROM_CUSTOMER',
    party: initialValues?.party ? String(initialValues.party) : '',
    sales_invoice: initialValues?.sales_invoice
      ? String(initialValues.sales_invoice)
      : '',
    purchase_bill: initialValues?.purchase_bill
      ? String(initialValues.purchase_bill)
      : '',
    payment_ledger: '',
    amount:
      initialValues?.suggestedAmount !== undefined &&
      Number.isFinite(initialValues.suggestedAmount)
        ? initialValues.suggestedAmount.toFixed(2)
        : '',
    payment_date: getTodayInIndia(),
    reference_no: '',
    notes: '',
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

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
      {message}
    </p>
  )
}

const formFieldNames = new Set([
  'payment_type',
  'party',
  'sales_invoice',
  'purchase_bill',
  'payment_ledger',
  'amount',
  'payment_date',
  'reference_no',
  'notes',
])

export function PaymentFormDrawer({
  initialValues,
  onClose,
}: PaymentFormDrawerProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const isInvoiceLocked = Boolean(initialValues?.lockInvoice)
  const accountingDropdownsQuery = useAccountingDropdowns()
  const [partySearch, setPartySearch] = useState('')
  const [selectedPartyLabel, setSelectedPartyLabel] = useState(
    initialValues?.partyName ?? '',
  )
  const [submitError, setSubmitError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<PaymentFormInput, unknown, PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: getDefaults(initialValues),
  })

  useEffect(() => {
    reset(getDefaults(initialValues))
    setPartySearch('')
    setSelectedPartyLabel(initialValues?.partyName ?? '')
    setSubmitError(null)
  }, [
    initialValues?.payment_type,
    initialValues?.party,
    initialValues?.partyName,
    initialValues?.sales_invoice,
    initialValues?.salesInvoiceNo,
    initialValues?.purchase_bill,
    initialValues?.suggestedAmount,
    reset,
  ])

  const paymentType = watch('payment_type')
  const partyId = watch('party')
  const selectedInvoiceId = watch('sales_invoice')
  const selectedBillId = watch('purchase_bill')
  const partyQuery = useQuery({
    queryKey: ['payment-parties', user?.id, paymentType, partySearch.trim()],
    queryFn: () => listPaymentParties(paymentType, partySearch.trim()),
    enabled: isAuthorized,
  })
  const openSalesInvoicesQuery = useQuery({
    queryKey: ['payment-sales-invoices', user?.id, partyId],
    queryFn: () => listOpenSalesInvoices(Number(partyId)),
    enabled:
      isAuthorized &&
      paymentType === 'RECEIPT_FROM_CUSTOMER' &&
      Number(partyId) > 0,
  })
  const openPurchaseBillsQuery = useQuery({
    queryKey: ['payment-purchase-bills', user?.id, partyId],
    queryFn: () => listOpenPurchaseBills(Number(partyId)),
    enabled:
      isAuthorized &&
      paymentType === 'PAYMENT_TO_VENDOR' &&
      Number(partyId) > 0,
  })
  const paymentMutation = useMutation({
    mutationFn: createPayment,
    onSuccess: async () => {
      await Promise.all(
        [
          'payments',
          'sales-invoices',
          'sales-invoice',
          'purchase-bills',
          'purchase-bill',
          'stock-units',
          'products',
          'low-stock',
          'payment-purchase-bills',
          'parties',
          'ledgers',
          'dashboard',
          'reports',
        ].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      )
      toast.success('Payment recorded.')
      onClose()
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const parties = partyQuery.data ?? []
  const displayedParties = useMemo(() => {
    if (!partyId || parties.some((party) => String(party.id) === partyId)) {
      return parties
    }
    return [
      {
        id: Number(partyId),
        name: selectedPartyLabel || `Party #${partyId}`,
      },
      ...parties,
    ]
  }, [partyId, parties, selectedPartyLabel])
  const salesInvoices = openSalesInvoicesQuery.data ?? []
  const purchaseBills = openPurchaseBillsQuery.data ?? []
  const selectedSalesInvoice = salesInvoices.find(
    (invoice) => String(invoice.id) === selectedInvoiceId,
  )
  const selectedPurchaseBill = purchaseBills.find(
    (bill) => String(bill.id) === selectedBillId,
  )
  const bankAndCashLedgers =
    accountingDropdownsQuery.data?.bank_and_cash_ledgers ?? []

  if (!isAuthorized) return null

  async function submitForm(values: PaymentFormValues) {
    setSubmitError(null)
    const payload: PaymentPayload = {
      payment_type: values.payment_type,
      party: Number(values.party),
      payment_ledger: Number(values.payment_ledger),
      amount: Number(values.amount).toFixed(2),
      payment_date: values.payment_date,
      reference_no: values.reference_no.trim(),
      notes: values.notes.trim(),
      ...(values.payment_type === 'RECEIPT_FROM_CUSTOMER' &&
      values.sales_invoice
        ? { sales_invoice: Number(values.sales_invoice) }
        : {}),
      ...(values.payment_type === 'PAYMENT_TO_VENDOR' && values.purchase_bill
        ? { purchase_bill: Number(values.purchase_bill) }
        : {}),
    }

    try {
      await paymentMutation.mutateAsync(payload)
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return
      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<PaymentFormInput>, {
            type: 'server',
            message,
          })
        }
      }
    }
  }

  function choosePaymentType(nextType: PaymentType) {
    if (nextType === paymentType || isInvoiceLocked) return
    setValue('payment_type', nextType, { shouldValidate: true })
    setValue('party', '', { shouldValidate: true })
    setValue('sales_invoice', '')
    setValue('purchase_bill', '')
    setValue('amount', '')
    setPartySearch('')
    setSelectedPartyLabel('')
  }

  function chooseParty(value: string) {
    setValue('party', value, { shouldValidate: true, shouldDirty: true })
    setValue('sales_invoice', '')
    setValue('purchase_bill', '')
    setValue('amount', '')
    const party = parties.find((item) => String(item.id) === value)
    setSelectedPartyLabel(party?.name ?? '')
  }

  function formatAmountOnBlur() {
    const amount = getValues('amount').trim()
    if (amount && Number.isFinite(Number(amount)) && Number(amount) > 0) {
      setValue('amount', Number(amount).toFixed(2), {
        shouldValidate: true,
        shouldDirty: true,
      })
    }
  }

  function updateLinkedAmount(value: string) {
    if (paymentType === 'RECEIPT_FROM_CUSTOMER') {
      setValue('sales_invoice', value, { shouldValidate: true, shouldDirty: true })
      setValue(
        'purchase_bill',
        '',
      )
      const invoice = salesInvoices.find(
        (item) => String(item.id) === value,
      )
      if (invoice) {
        const due = Number(invoice.grand_total) - Number(invoice.paid_amount)
        if (Number.isFinite(due) && due > 0) {
          setValue('amount', due.toFixed(2), {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      }
      return
    }
    setValue('purchase_bill', value, { shouldValidate: true, shouldDirty: true })
    setValue('sales_invoice', '')
    const bill = purchaseBills.find((item) => String(item.id) === value)
    if (bill) {
      const due = Number(bill.grand_total) - Number(bill.paid_amount)
      if (Number.isFinite(due) && due > 0) {
        setValue('amount', due.toFixed(2), {
          shouldValidate: true,
          shouldDirty: true,
        })
      }
    }
  }

  const linkedDocumentId =
    paymentType === 'RECEIPT_FROM_CUSTOMER'
      ? selectedInvoiceId
      : selectedBillId

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close payment form"
        className="absolute inset-0 cursor-default"
        disabled={paymentMutation.isPending}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="payment-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="payment-drawer-title"
            >
              {paymentType === 'RECEIPT_FROM_CUSTOMER'
                ? 'Receive Payment'
                : 'Pay Vendor'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Record a customer receipt or vendor payment.
            </p>
          </div>
          <button
            aria-label="Close payment form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={paymentMutation.isPending}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit(submitForm)}
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {submitError && (
              <p
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                role="alert"
              >
                {submitError}
              </p>
            )}

            <div>
              <span className={labelClass}>Payment type</span>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-[#343942] dark:bg-[#2A2E35]">
                {(
                  [
                    ['RECEIPT_FROM_CUSTOMER', 'Receive Payment'],
                    ['PAYMENT_TO_VENDOR', 'Pay Vendor'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    aria-pressed={paymentType === type}
                    className={
                      paymentType === type
                        ? 'rounded px-3 py-1.5 text-sm font-medium text-slate-900 bg-white shadow-sm dark:bg-[#22252A] dark:text-[#E5E7EB]'
                        : 'rounded px-3 py-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]'
                    }
                    disabled={isInvoiceLocked || paymentMutation.isPending}
                    key={type}
                    onClick={() => choosePaymentType(type)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input type="hidden" {...register('payment_type')} />
              {errors.payment_type && (
                <FieldError message={errors.payment_type.message} />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="payment-party-search">
                  {paymentType === 'RECEIPT_FROM_CUSTOMER'
                    ? 'Customer'
                    : 'Vendor'}
                </label>
                {!isInvoiceLocked && (
                  <input
                    autoComplete="off"
                    className={`${fieldClass} mb-2`}
                    id="payment-party-search"
                    onChange={(event) => setPartySearch(event.target.value)}
                    placeholder={`Search ${paymentType === 'RECEIPT_FROM_CUSTOMER' ? 'customers' : 'vendors'}`}
                    value={partySearch}
                  />
                )}
                <select
                  aria-invalid={Boolean(errors.party)}
                  className={fieldClass}
                  disabled={isInvoiceLocked}
                  id={isInvoiceLocked ? 'payment-party' : 'payment-party-select'}
                  onChange={(event) => chooseParty(event.target.value)}
                  value={partyId}
                >
                  <option value="">Choose a {paymentType === 'RECEIPT_FROM_CUSTOMER' ? 'customer' : 'vendor'}</option>
                  {displayedParties.map((party) => (
                    <option key={party.id} value={party.id}>
                      {party.name}
                    </option>
                  ))}
                </select>
                <input type="hidden" {...register('party')} />
                {partyQuery.isError && (
                  <FieldError message={`Could not load parties: ${parseApiError(partyQuery.error).message}`} />
                )}
                {errors.party && <FieldError message={errors.party.message} />}
              </div>

              <div>
                <label className={labelClass} htmlFor="payment-linked-document">
                  Linked {paymentType === 'RECEIPT_FROM_CUSTOMER' ? 'invoice' : 'bill'} (optional)
                </label>
                <select
                  className={fieldClass}
                  disabled={isInvoiceLocked || !partyId}
                  id="payment-linked-document"
                  onChange={(event) => updateLinkedAmount(event.target.value)}
                  value={linkedDocumentId}
                >
                  <option value="">On account (no linked document)</option>
                  {paymentType === 'RECEIPT_FROM_CUSTOMER'
                    ? (
                      <>
                        {isInvoiceLocked &&
                          selectedInvoiceId &&
                          !salesInvoices.some(
                            (invoice) => String(invoice.id) === selectedInvoiceId,
                          ) && (
                            <option value={selectedInvoiceId}>
                              {initialValues?.salesInvoiceNo ||
                                `Sales invoice #${selectedInvoiceId}`}
                              {initialValues?.suggestedAmount !== undefined &&
                              Number.isFinite(initialValues.suggestedAmount)
                                ? ` · Due ${formatINR(initialValues.suggestedAmount)}`
                                : ''}
                            </option>
                          )}
                        {salesInvoices.map((invoice) => {
                        const due =
                          Number(invoice.grand_total) - Number(invoice.paid_amount)
                        return (
                          <option key={invoice.id} value={invoice.id}>
                            {invoice.invoice_no ?? 'Draft (Unassigned)'} · Due{' '}
                            {Number.isFinite(due) ? formatINR(due) : '—'}
                          </option>
                        )
                        })}
                      </>
                    )
                    : purchaseBills.map((bill) => {
                        const due = Number(bill.grand_total) - Number(bill.paid_amount)
                        return (
                          <option key={bill.id} value={bill.id}>
                            {bill.vendor_bill_no || `Purchase bill #${bill.id}`} · Due{' '}
                            {Number.isFinite(due) ? formatINR(due) : '—'}
                          </option>
                        )
                      })}
                </select>
                {openSalesInvoicesQuery.isError &&
                  paymentType === 'RECEIPT_FROM_CUSTOMER' && (
                    <FieldError message={`Could not load invoices: ${parseApiError(openSalesInvoicesQuery.error).message}`} />
                  )}
                {openPurchaseBillsQuery.isError &&
                  paymentType === 'PAYMENT_TO_VENDOR' && (
                    <FieldError message={`Could not load purchase bills: ${parseApiError(openPurchaseBillsQuery.error).message}`} />
                  )}
                {selectedSalesInvoice && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                    Remaining balance:{' '}
                    {(() => {
                      const remaining =
                        Number(selectedSalesInvoice.grand_total) -
                        Number(selectedSalesInvoice.paid_amount)
                      return Number.isFinite(remaining)
                        ? formatINR(remaining)
                        : '—'
                    })()}
                  </p>
                )}
                {selectedPurchaseBill && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                    Remaining balance:{' '}
                    {(() => {
                      const remaining =
                        Number(selectedPurchaseBill.grand_total) -
                        Number(selectedPurchaseBill.paid_amount)
                      return Number.isFinite(remaining)
                        ? formatINR(remaining)
                        : '—'
                    })()}
                  </p>
                )}
                <input type="hidden" {...register('sales_invoice')} />
                <input type="hidden" {...register('purchase_bill')} />
              </div>

              <div>
                <label className={labelClass} htmlFor="payment-ledger">
                  Cash or bank account
                </label>
                <select
                  aria-invalid={Boolean(errors.payment_ledger)}
                  className={fieldClass}
                  id="payment-ledger"
                  {...register('payment_ledger')}
                >
                  <option value="">Choose an account</option>
                  {bankAndCashLedgers.map((ledger) => (
                    <option key={ledger.id} value={ledger.id}>
                      {ledger.name} ({ledger.group_name})
                    </option>
                  ))}
                </select>
                {accountingDropdownsQuery.isError && (
                  <FieldError message={`Could not load cash and bank accounts: ${parseApiError(accountingDropdownsQuery.error).message}`} />
                )}
                {!accountingDropdownsQuery.isLoading &&
                  !accountingDropdownsQuery.isError &&
                  bankAndCashLedgers.length === 0 && (
                    <FieldError message="No cash or bank accounts are available. Add a cash or bank ledger before recording payments." />
                  )}
                {errors.payment_ledger && (
                  <FieldError message={errors.payment_ledger.message} />
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="payment-amount">
                  Amount
                </label>
                <input
                  aria-invalid={Boolean(errors.amount)}
                  className={`${fieldClass} text-right tabular-nums`}
                  id="payment-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...register('amount', { onBlur: formatAmountOnBlur })}
                />
                {errors.amount && <FieldError message={errors.amount.message} />}
              </div>

              <div>
                <label className={labelClass} htmlFor="payment-date">
                  Payment date
                </label>
                <input
                  aria-invalid={Boolean(errors.payment_date)}
                  className={`${fieldClass} tabular-nums`}
                  id="payment-date"
                  type="date"
                  {...register('payment_date')}
                />
                {errors.payment_date && (
                  <FieldError message={errors.payment_date.message} />
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="payment-reference">
                  Reference (UTR / cheque / UPI)
                </label>
                <input
                  aria-invalid={Boolean(errors.reference_no)}
                  className={`${fieldClass} tabular-nums`}
                  id="payment-reference"
                  maxLength={120}
                  {...register('reference_no')}
                />
                {errors.reference_no && (
                  <FieldError message={errors.reference_no.message} />
                )}
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="payment-notes">
                  Notes
                </label>
                <textarea
                  aria-invalid={Boolean(errors.notes)}
                  className={fieldClass}
                  id="payment-notes"
                  rows={3}
                  {...register('notes')}
                />
                {errors.notes && <FieldError message={errors.notes.message} />}
              </div>
            </div>
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={paymentMutation.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={
                paymentMutation.isPending ||
                accountingDropdownsQuery.isLoading ||
                bankAndCashLedgers.length === 0
              }
              type="submit"
            >
              {paymentMutation.isPending ? 'Saving…' : 'Record Payment'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, LoaderCircle, X } from 'lucide-react'
import { useState } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { useAccountingDropdowns } from '../useAccountingDropdowns'
import { createContraTransfer, type ContraPayload } from './contraApi'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const contraFormSchema = z
  .object({
    source_ledger: z.string().regex(/^[1-9]\d*$/, 'Choose a source account.'),
    destination_ledger: z
      .string()
      .regex(/^[1-9]\d*$/, 'Choose a destination account.'),
    amount: z
      .string()
      .trim()
      .regex(
        /^\d{1,12}(?:\.\d{1,2})?$/,
        'Enter a positive amount with up to 2 decimal places.',
      )
      .refine((value) => Number(value) > 0, 'Amount must be greater than zero.'),
    transfer_date: z.iso.date('Enter a valid transfer date.'),
    narration: z.string().trim(),
  })
  .refine(
    (values) => values.source_ledger !== values.destination_ledger,
    {
      message: 'Source and destination accounts must be different',
      path: ['destination_ledger'],
    },
  )

type ContraFormInput = z.input<typeof contraFormSchema>
type ContraFormValues = z.output<typeof contraFormSchema>

const formFieldNames = new Set([
  'source_ledger',
  'destination_ledger',
  'amount',
  'transfer_date',
  'narration',
])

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

interface ContraFormDrawerProps {
  onClose: () => void
}

export function ContraFormDrawer({ onClose }: ContraFormDrawerProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const dropdownsQuery = useAccountingDropdowns()
  const bankAndCashLedgers =
    dropdownsQuery.data?.bank_and_cash_ledgers ?? []
  const [submitError, setSubmitError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ContraFormInput, unknown, ContraFormValues>({
    resolver: zodResolver(contraFormSchema),
    defaultValues: {
      source_ledger: '',
      destination_ledger: '',
      amount: '',
      transfer_date: getTodayInIndia(),
      narration: '',
    },
  })

  const contraMutation = useMutation({
    mutationFn: createContraTransfer,
    onSuccess: async () => {
      await Promise.all(
        ['contra', 'ledgers', 'vouchers', 'dashboard', 'reports'].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      )
      toast.success('Cash & bank transfer recorded.')
      onClose()
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!isAuthorized) return null

  async function submitForm(values: ContraFormValues) {
    setSubmitError(null)
    const payload: ContraPayload = {
      source_ledger: Number(values.source_ledger),
      destination_ledger: Number(values.destination_ledger),
      amount: Number(values.amount).toFixed(2),
      transfer_date: values.transfer_date,
      narration: values.narration,
    }

    try {
      await contraMutation.mutateAsync(payload)
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return
      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<ContraFormInput>, {
            type: 'server',
            message,
          })
        }
      }
    }
  }

  function swapAccounts() {
    const source = watch('source_ledger')
    const destination = watch('destination_ledger')
    setValue('source_ledger', destination, {
      shouldDirty: true,
      shouldValidate: true,
    })
    setValue('destination_ledger', source, {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close transfer form"
        className="absolute inset-0 cursor-default"
        disabled={contraMutation.isPending}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="contra-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="contra-drawer-title"
            >
              New cash &amp; bank transfer
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Move funds between your cash and bank accounts.
            </p>
          </div>
          <button
            aria-label="Close transfer form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={contraMutation.isPending}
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

            {dropdownsQuery.isError && (
              <p
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                role="alert"
              >
                Could not load Cash &amp; Bank accounts:{' '}
                {parseApiError(dropdownsQuery.error).message}
              </p>
            )}

            {bankAndCashLedgers.length < 2 && dropdownsQuery.isSuccess && (
              <div
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#9CA3AF]"
                role="status"
              >
                At least two Cash &amp; Bank accounts are needed to record a
                transfer.{' '}
                <Link
                  className="font-medium text-slate-900 underline underline-offset-2 dark:text-[#E5E7EB]"
                  to="/books/ledgers"
                >
                  Manage ledgers
                </Link>
                .
              </div>
            )}

            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div>
                <label className={labelClass} htmlFor="contra-source-ledger">
                  Source account
                </label>
                <select
                  className={fieldClass}
                  id="contra-source-ledger"
                  {...register('source_ledger')}
                >
                  <option value="">Choose account</option>
                  {bankAndCashLedgers.map((ledger) => (
                    <option key={ledger.id} value={ledger.id}>
                      {ledger.name} ({ledger.group_name})
                    </option>
                  ))}
                </select>
                <FieldError message={errors.source_ledger?.message} />
              </div>

              <button
                aria-label="Swap source and destination accounts"
                className="justify-self-center rounded-md border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
                disabled={
                  contraMutation.isPending || bankAndCashLedgers.length < 2
                }
                onClick={swapAccounts}
                title="Swap accounts"
                type="button"
              >
                <ArrowLeftRight aria-hidden="true" size={16} />
              </button>

              <div>
                <label
                  className={labelClass}
                  htmlFor="contra-destination-ledger"
                >
                  Destination account
                </label>
                <select
                  className={fieldClass}
                  id="contra-destination-ledger"
                  {...register('destination_ledger')}
                >
                  <option value="">Choose account</option>
                  {bankAndCashLedgers.map((ledger) => (
                    <option key={ledger.id} value={ledger.id}>
                      {ledger.name} ({ledger.group_name})
                    </option>
                  ))}
                </select>
                <FieldError message={errors.destination_ledger?.message} />
              </div>
            </div>

            {dropdownsQuery.isLoading && (
              <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                Loading Cash &amp; Bank accounts…
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="contra-amount">
                  Amount
                </label>
                <input
                  className={`${fieldClass} text-right tabular-nums`}
                  id="contra-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...register('amount')}
                />
                <FieldError message={errors.amount?.message} />
              </div>
              <div>
                <label className={labelClass} htmlFor="contra-transfer-date">
                  Transfer date
                </label>
                <input
                  className={`${fieldClass} tabular-nums`}
                  id="contra-transfer-date"
                  type="date"
                  {...register('transfer_date')}
                />
                <FieldError message={errors.transfer_date?.message} />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="contra-narration">
                Narration (optional)
              </label>
              <textarea
                className={`${fieldClass} min-h-24 resize-y`}
                id="contra-narration"
                rows={3}
                {...register('narration')}
              />
              <FieldError message={errors.narration?.message} />
            </div>
          </div>

          <footer className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={contraMutation.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={
                contraMutation.isPending ||
                dropdownsQuery.isLoading ||
                dropdownsQuery.isError ||
                bankAndCashLedgers.length < 2
              }
              type="submit"
            >
              {contraMutation.isPending && (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin"
                  size={15}
                />
              )}
              Record transfer
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

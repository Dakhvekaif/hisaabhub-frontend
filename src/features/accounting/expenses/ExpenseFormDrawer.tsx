import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm, type FieldPath } from 'react-hook-form'
import { LoaderCircle, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { createLedger, type AccountingAccountGroup } from '../accountingApi'
import { useAccountingDropdowns } from '../useAccountingDropdowns'
import { createExpense, type ExpensePayload } from './expensesApi'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const expenseFormSchema = z.object({
  expense_ledger: z.string().regex(/^[1-9]\d*$/, 'Choose an expense category.'),
  payment_ledger: z.string().regex(/^[1-9]\d*$/, 'Choose a cash or bank account.'),
  amount: z
    .string()
    .trim()
    .regex(
      /^\d{1,12}(?:\.\d{1,2})?$/,
      'Enter a positive amount with up to 2 decimal places.',
    )
    .refine((value) => Number(value) > 0, 'Amount must be greater than zero.'),
  expense_date: z.iso.date('Enter a valid expense date.'),
  vendor_name: z.string().trim().max(150, 'Vendor name must be 150 characters or fewer.'),
  bill_reference: z.string().trim().max(100, 'Bill reference must be 100 characters or fewer.'),
  notes: z.string().trim(),
})

type ExpenseFormInput = z.input<typeof expenseFormSchema>
type ExpenseFormValues = z.output<typeof expenseFormSchema>

const formFieldNames = new Set([
  'expense_ledger',
  'payment_ledger',
  'amount',
  'expense_date',
  'vendor_name',
  'bill_reference',
  'notes',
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

function getDetailsMessage(details: unknown, field: string): string | undefined {
  if (typeof details !== 'object' || details === null) return undefined
  const detail = Object.entries(details).find(([name]) => name === field)?.[1]
  return getErrorMessage(detail)
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
      {message}
    </p>
  )
}

function getDefaultExpenseGroup(groups: AccountingAccountGroup[]): string {
  const expenseGroups = groups.filter((group) => group.category === 'EXPENSE')
  const preferred = expenseGroups.find(
    (group) => group.name.toLocaleLowerCase() === 'indirect expenses',
  )
  return String((preferred ?? expenseGroups[0])?.id ?? '')
}

interface ExpenseFormDrawerProps {
  onClose: () => void
}

export function ExpenseFormDrawer({ onClose }: ExpenseFormDrawerProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const dropdownsQuery = useAccountingDropdowns()
  const accountGroups = dropdownsQuery.data?.account_groups ?? []
  const expenseGroups = accountGroups.filter(
    (group) => group.category === 'EXPENSE',
  )
  const expenseLedgers = dropdownsQuery.data?.expense_ledgers ?? []
  const bankAndCashLedgers =
    dropdownsQuery.data?.bank_and_cash_ledgers ?? []
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isNewLedgerOpen, setIsNewLedgerOpen] = useState(false)
  const [newLedgerName, setNewLedgerName] = useState('')
  const [newLedgerGroup, setNewLedgerGroup] = useState('')
  const [newLedgerNameError, setNewLedgerNameError] = useState<string | null>(
    null,
  )
  const [newLedgerGroupError, setNewLedgerGroupError] = useState<string | null>(
    null,
  )
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ExpenseFormInput, unknown, ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      expense_ledger: '',
      payment_ledger: '',
      amount: '',
      expense_date: getTodayInIndia(),
      vendor_name: '',
      bill_reference: '',
      notes: '',
    },
  })

  useEffect(() => {
    if (
      !expenseGroups.some((group) => String(group.id) === newLedgerGroup)
    ) {
      setNewLedgerGroup(getDefaultExpenseGroup(accountGroups))
    }
  }, [accountGroups, expenseGroups, newLedgerGroup])

  const expenseMutation = useMutation({
    mutationFn: createExpense,
    onSuccess: async () => {
      await Promise.all(
        ['expenses', 'ledgers', 'dashboard', 'reports'].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      )
      toast.success('Expense recorded.')
      onClose()
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const ledgerMutation = useMutation({
    mutationFn: createLedger,
    onSuccess: async (ledger) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounting-dropdowns'] }),
        queryClient.invalidateQueries({ queryKey: ['ledgers'] }),
      ])
      setValue('expense_ledger', String(ledger.id), {
        shouldDirty: true,
        shouldValidate: true,
      })
      setNewLedgerName('')
      setNewLedgerNameError(null)
      setNewLedgerGroupError(null)
      setIsNewLedgerOpen(false)
      toast.success('Expense ledger created.')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
      setNewLedgerNameError(
        getDetailsMessage(parsed.details, 'name') ?? parsed.message,
      )
      setNewLedgerGroupError(getDetailsMessage(parsed.details, 'group') ?? null)
    },
  })

  if (!isAuthorized) return null

  async function submitForm(values: ExpenseFormValues) {
    setSubmitError(null)
    const payload: ExpensePayload = {
      expense_ledger: Number(values.expense_ledger),
      payment_ledger: Number(values.payment_ledger),
      amount: Number(values.amount).toFixed(2),
      expense_date: values.expense_date,
      vendor_name: values.vendor_name,
      bill_reference: values.bill_reference,
      notes: values.notes,
    }

    try {
      await expenseMutation.mutateAsync(payload)
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return
      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<ExpenseFormInput>, {
            type: 'server',
            message,
          })
        }
      }
    }
  }

  function submitNewLedger() {
    setNewLedgerNameError(null)
    setNewLedgerGroupError(null)
    const name = newLedgerName.trim()
    if (!name) {
      setNewLedgerNameError('Enter an expense ledger name.')
      return
    }
    if (!newLedgerGroup) {
      setNewLedgerGroupError('Choose an expense account group.')
      return
    }
    ledgerMutation.mutate({
      name,
      group: Number(newLedgerGroup),
      opening_balance: '0.00',
      opening_balance_type: 'DR',
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close expense form"
        className="absolute inset-0 cursor-default"
        disabled={expenseMutation.isPending || ledgerMutation.isPending}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="expense-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="expense-drawer-title"
            >
              Record expense
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Record a business expense paid from a cash or bank account.
            </p>
          </div>
          <button
            aria-label="Close expense form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={expenseMutation.isPending || ledgerMutation.isPending}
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
                Could not load accounting dropdowns:{' '}
                {parseApiError(dropdownsQuery.error).message}
              </p>
            )}

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label
                  className="text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                  htmlFor="expense-ledger"
                >
                  Expense category
                </label>
                <button
                  aria-expanded={isNewLedgerOpen}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline disabled:opacity-50 dark:text-[#E5E7EB]"
                  disabled={expenseGroups.length === 0 || ledgerMutation.isPending}
                  onClick={() => {
                    setIsNewLedgerOpen((open) => !open)
                    setNewLedgerNameError(null)
                    setNewLedgerGroupError(null)
                  }}
                  type="button"
                >
                  <Plus aria-hidden="true" size={14} />
                  New Expense Ledger
                </button>
              </div>
              <select
                className={fieldClass}
                id="expense-ledger"
                {...register('expense_ledger')}
              >
                <option value="">Choose an expense category</option>
                {expenseLedgers.map((ledger) => (
                  <option key={ledger.id} value={ledger.id}>
                    {ledger.name}
                  </option>
                ))}
              </select>
              {errors.expense_ledger && (
                <FieldError message={errors.expense_ledger.message} />
              )}
              {dropdownsQuery.isLoading && (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                  Loading expense categories…
                </p>
              )}
              {dropdownsQuery.isSuccess && expenseLedgers.length === 0 && (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                  No expense ledgers are available. Create one to continue.
                </p>
              )}

              {isNewLedgerOpen && (
                <div
                  className="mt-3 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-[#343942] dark:bg-[#2A2E35]"
                >
                  <div>
                    <label
                      className={labelClass}
                      htmlFor="new-expense-ledger-name"
                    >
                      New ledger name
                    </label>
                    <input
                      autoComplete="off"
                      className={fieldClass}
                      id="new-expense-ledger-name"
                      maxLength={150}
                      onChange={(event) => {
                        setNewLedgerName(event.target.value)
                        setNewLedgerNameError(null)
                      }}
                      value={newLedgerName}
                    />
                    <FieldError message={newLedgerNameError ?? undefined} />
                  </div>
                  <div>
                    <label
                      className={labelClass}
                      htmlFor="new-expense-ledger-group"
                    >
                      Expense account group
                    </label>
                    <select
                      className={fieldClass}
                      id="new-expense-ledger-group"
                      onChange={(event) => {
                        setNewLedgerGroup(event.target.value)
                        setNewLedgerGroupError(null)
                      }}
                      value={newLedgerGroup}
                    >
                      <option value="">Choose an expense group</option>
                      {expenseGroups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </select>
                    <FieldError message={newLedgerGroupError ?? undefined} />
                  </div>
                  <button
                    className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                    disabled={ledgerMutation.isPending}
                    onClick={submitNewLedger}
                    type="button"
                  >
                    {ledgerMutation.isPending && (
                      <LoaderCircle
                        aria-hidden="true"
                        className="animate-spin"
                        size={15}
                      />
                    )}
                    Create and select
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="expense-payment-ledger">
                Paid from
              </label>
              <select
                className={fieldClass}
                id="expense-payment-ledger"
                {...register('payment_ledger')}
              >
                <option value="">Choose a cash or bank account</option>
                {bankAndCashLedgers.map((ledger) => (
                  <option key={ledger.id} value={ledger.id}>
                    {ledger.name}
                  </option>
                ))}
              </select>
              {errors.payment_ledger && (
                <FieldError message={errors.payment_ledger.message} />
              )}
              {dropdownsQuery.isSuccess && bankAndCashLedgers.length === 0 && (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                  No cash or bank accounts are available.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="expense-amount">
                  Amount
                </label>
                <input
                  className={`${fieldClass} text-right tabular-nums`}
                  id="expense-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...register('amount')}
                />
                {errors.amount && (
                  <FieldError message={errors.amount.message} />
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-date">
                  Expense date
                </label>
                <input
                  className={`${fieldClass} tabular-nums`}
                  id="expense-date"
                  type="date"
                  {...register('expense_date')}
                />
                {errors.expense_date && (
                  <FieldError message={errors.expense_date.message} />
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="expense-vendor">
                  Vendor (optional)
                </label>
                <input
                  className={fieldClass}
                  id="expense-vendor"
                  maxLength={150}
                  {...register('vendor_name')}
                />
                {errors.vendor_name && (
                  <FieldError message={errors.vendor_name.message} />
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-bill-reference">
                  Bill reference (optional)
                </label>
                <input
                  className={`${fieldClass} tabular-nums`}
                  id="expense-bill-reference"
                  maxLength={100}
                  {...register('bill_reference')}
                />
                {errors.bill_reference && (
                  <FieldError message={errors.bill_reference.message} />
                )}
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="expense-notes">
                Notes (optional)
              </label>
              <textarea
                className={`${fieldClass} min-h-24 resize-y`}
                id="expense-notes"
                rows={3}
                {...register('notes')}
              />
              {errors.notes && <FieldError message={errors.notes.message} />}
            </div>
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={expenseMutation.isPending || ledgerMutation.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={
                expenseMutation.isPending ||
                ledgerMutation.isPending ||
                dropdownsQuery.isLoading
              }
              type="submit"
            >
              {expenseMutation.isPending ? 'Recording…' : 'Record expense'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

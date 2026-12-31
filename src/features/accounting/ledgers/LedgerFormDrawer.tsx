import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { X } from 'lucide-react'
import { z } from 'zod'
import { parseApiError } from '../../../lib/format'
import type {
  AccountingAccountGroup,
  AccountingCategory,
  AccountingLedger,
  AccountingLedgerPayload,
  BalanceType,
} from '../accountingApi'

const decimalPattern = /^-?\d{0,12}(?:\.\d{0,2})?$/
const ledgerFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a ledger name.').max(150),
  group: z.string().regex(/^\d+$/, 'Choose an account group.'),
  opening_balance: z
    .string()
    .trim()
    .min(1, 'Enter an opening balance.')
    .regex(decimalPattern, 'Enter a valid amount with up to 2 decimal places.'),
  opening_balance_type: z.enum(['DR', 'CR']),
})

type LedgerFormInput = z.input<typeof ledgerFormSchema>
type LedgerFormValues = z.output<typeof ledgerFormSchema>

interface LedgerFormDrawerProps {
  ledger: AccountingLedger | null
  accountGroups: AccountingAccountGroup[]
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: AccountingLedgerPayload) => Promise<void>
}

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

function getDefaults(ledger: AccountingLedger | null): LedgerFormInput {
  return {
    name: ledger?.name ?? '',
    group: ledger ? String(ledger.group) : '',
    opening_balance: ledger?.opening_balance ?? '0.00',
    opening_balance_type: ledger?.opening_balance_type ?? 'DR',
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
  'name',
  'group',
  'opening_balance',
  'opening_balance_type',
])

function getDefaultBalanceType(category: AccountingCategory): BalanceType {
  return category === 'ASSET' || category === 'EXPENSE' ? 'DR' : 'CR'
}

export function LedgerFormDrawer({
  ledger,
  accountGroups,
  isSaving,
  onClose,
  onSubmit,
}: LedgerFormDrawerProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<LedgerFormInput, unknown, LedgerFormValues>({
    resolver: zodResolver(ledgerFormSchema),
    defaultValues: getDefaults(ledger),
  })
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [groupSearch, setGroupSearch] = useState('')
  const [isGroupMenuOpen, setIsGroupMenuOpen] = useState(false)
  const selectedGroupId = watch('group')

  const groupsByCategory = useMemo(() => {
    const normalizedSearch = groupSearch.trim().toLocaleLowerCase()
    return accountGroups.reduce(
      (groups, group) => {
        const label = `${group.name} ${group.category} ${
          group.is_cash_or_bank_group ? 'cash bank' : ''
        }`
        if (
          !normalizedSearch ||
          label.toLocaleLowerCase().includes(normalizedSearch)
        ) {
          groups[group.category].push(group)
        }
        return groups
      },
      {
        ASSET: [] as AccountingAccountGroup[],
        LIABILITY: [] as AccountingAccountGroup[],
        EQUITY: [] as AccountingAccountGroup[],
        INCOME: [] as AccountingAccountGroup[],
        EXPENSE: [] as AccountingAccountGroup[],
      },
    )
  }, [accountGroups, groupSearch])

  useEffect(() => {
    reset(getDefaults(ledger))
    const selected = accountGroups.find(
      (group) => group.id === ledger?.group,
    )
    setGroupSearch(selected ? `${selected.name} · ${selected.category}` : '')
    setSubmitError(null)
    setIsGroupMenuOpen(false)
  }, [accountGroups, ledger, reset])

  const submitForm = handleSubmit(async (values) => {
    setSubmitError(null)
    try {
      await onSubmit({
        name: values.name,
        group: Number(values.group),
        opening_balance: values.opening_balance,
        opening_balance_type: values.opening_balance_type,
      })
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return

      for (const [field, detail] of Object.entries(parsed.details)) {
        if (!formFieldNames.has(field)) continue
        const message = getErrorMessage(detail)
        if (message) {
          setError(field as FieldPath<LedgerFormInput>, {
            type: 'server',
            message,
          })
        }
      }
    }
  })

  function chooseGroup(group: AccountingAccountGroup) {
    setValue('group', String(group.id), {
      shouldDirty: true,
      shouldValidate: true,
    })
    setGroupSearch(`${group.name} · ${group.category}`)
    setIsGroupMenuOpen(false)
    if (!ledger) {
      setValue('opening_balance_type', getDefaultBalanceType(group.category), {
        shouldDirty: true,
      })
    }
  }

  const selectedGroup = accountGroups.find(
    (group) => String(group.id) === selectedGroupId,
  )

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close ledger form"
        className="absolute inset-0 cursor-default"
        disabled={isSaving}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="ledger-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="ledger-drawer-title"
            >
              {ledger ? 'Edit ledger' : 'Add ledger'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Set the ledger name, account group, and opening balance.
            </p>
          </div>
          <button
            aria-label="Close ledger form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={isSaving}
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

            <div>
              <label className={labelClass} htmlFor="ledger-name">
                Ledger name
              </label>
              <input
                autoComplete="off"
                className={fieldClass}
                id="ledger-name"
                maxLength={150}
                {...register('name')}
              />
              {errors.name && <FieldError message={errors.name.message} />}
            </div>

            <div className="relative">
              <label className={labelClass} htmlFor="ledger-group-search">
                Account group
              </label>
              <input
                aria-controls="ledger-group-options"
                aria-expanded={isGroupMenuOpen}
                aria-haspopup="listbox"
                aria-invalid={Boolean(errors.group)}
                autoComplete="off"
                className={fieldClass}
                id="ledger-group-search"
                onChange={(event) => {
                  setGroupSearch(event.target.value)
                  setIsGroupMenuOpen(true)
                  setValue('group', '', { shouldValidate: true })
                }}
                onFocus={() => {
                  setGroupSearch('')
                  setIsGroupMenuOpen(true)
                }}
                role="combobox"
                value={
                  isGroupMenuOpen
                    ? groupSearch
                    : selectedGroup
                      ? `${selectedGroup.name} · ${selectedGroup.category}`
                      : groupSearch
                }
              />
              <input type="hidden" {...register('group')} />
              {isGroupMenuOpen && (
                <div
                  className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-sm dark:border-[#343942] dark:bg-[#22252A]"
                  id="ledger-group-options"
                  role="listbox"
                >
                  {(
                    [
                      'ASSET',
                      'LIABILITY',
                      'EQUITY',
                      'INCOME',
                      'EXPENSE',
                    ] as const
                  ).map((category) => {
                    const groups = groupsByCategory[category]
                    if (groups.length === 0) return null
                    return (
                      <div key={category}>
                        <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#9CA3AF]">
                          {category}
                        </p>
                        {groups.map((group) => (
                          <button
                            aria-selected={String(group.id) === selectedGroupId}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                            key={group.id}
                            onClick={() => chooseGroup(group)}
                            role="option"
                            type="button"
                          >
                            <span>{group.name}</span>
                            {group.is_cash_or_bank_group && (
                              <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                                Cash/Bank
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )
                  })}
                  {accountGroups.length === 0 && (
                    <p className="px-3 py-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
                      No account groups are available.
                    </p>
                  )}
                  {accountGroups.length > 0 &&
                    !Object.values(groupsByCategory).some(
                      (groups) => groups.length > 0,
                    ) && (
                      <p className="px-3 py-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
                        No matching account groups.
                      </p>
                    )}
                </div>
              )}
              {errors.group && <FieldError message={errors.group.message} />}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="ledger-opening-balance">
                  Opening balance
                </label>
                <input
                  className={`${fieldClass} tabular-nums`}
                  id="ledger-opening-balance"
                  inputMode="decimal"
                  {...register('opening_balance')}
                />
                {errors.opening_balance && (
                  <FieldError message={errors.opening_balance.message} />
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="ledger-opening-type">
                  Balance type
                </label>
                <select
                  className={fieldClass}
                  id="ledger-opening-type"
                  {...register('opening_balance_type')}
                >
                  <option value="DR">Debit (DR)</option>
                  <option value="CR">Credit (CR)</option>
                </select>
                {errors.opening_balance_type && (
                  <FieldError message={errors.opening_balance_type.message} />
                )}
              </div>
            </div>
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
              {isSaving ? 'Saving…' : ledger ? 'Save changes' : 'Create ledger'}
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

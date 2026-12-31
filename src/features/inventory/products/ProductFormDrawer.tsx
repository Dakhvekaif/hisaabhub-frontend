import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '../../auth/AuthContext'
import { parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import type { Product, ProductPayload } from './productsApi'
import { listTaxRates } from './productsApi'

const units = ['PCS', 'NOS', 'KG', 'MTR', 'SET', 'BOX', 'PAIR'] as const
const unitOptions = [...units, 'CUSTOM'] as const
const decimalPattern = /^-?\d{0,12}(?:\.\d{0,2})?$/
const maxInteger = 4294967295

const productFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a product name.').max(200),
    sku: z.string().trim().min(1, 'Enter an SKU.').max(100),
    category: z.string().max(120, 'Category must be 120 characters or fewer.'),
    hsn_code: z.string().max(20, 'HSN code must be 20 characters or fewer.'),
    unit: z.enum(unitOptions),
    custom_unit: z.string().max(30, 'Unit must be 30 characters or fewer.'),
    default_tax: z.string().refine(
      (value) => value === '' || /^\d+$/.test(value),
      'Choose a valid tax rate.',
    ),
    default_selling_price: z
      .string()
      .refine((value) => value.trim() !== '', 'Enter a selling price.')
      .regex(decimalPattern, 'Enter a valid amount with up to 2 decimal places.'),
    default_purchase_price: z
      .string()
      .refine((value) => value.trim() !== '', 'Enter a purchase price.')
      .regex(decimalPattern, 'Enter a valid amount with up to 2 decimal places.'),
    min_stock_threshold: z
      .string()
      .regex(/^\d+$/, 'Enter a whole number of units.')
      .refine(
        (value) => Number(value) <= maxInteger,
        'The minimum stock threshold exceeds the allowed limit.',
      )
      .transform(Number),
    is_active: z.boolean(),
  })
  .superRefine((values, context) => {
    if (values.unit === 'CUSTOM' && values.custom_unit.trim() === '') {
      context.addIssue({
        code: 'custom',
        path: ['custom_unit'],
        message: 'Enter a custom unit.',
      })
    }
  })

type ProductFormInput = z.input<typeof productFormSchema>
type ProductFormValues = z.output<typeof productFormSchema>

interface ProductFormDrawerProps {
  product: Product | null
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: ProductPayload) => Promise<void>
}

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

function getDefaults(
  product: Product | null,
  isGstRegistered: boolean,
): ProductFormInput {
  const savedUnit = product?.unit ?? 'PCS'
  const presetUnit = units.find((unit) => unit === savedUnit)
  return {
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? '',
    hsn_code: product?.hsn_code ?? '',
    unit: presetUnit ?? 'CUSTOM',
    custom_unit: presetUnit ? '' : savedUnit,
    default_tax:
      !isGstRegistered || product?.default_tax == null
        ? ''
        : String(product.default_tax),
    default_selling_price: product?.default_selling_price ?? '0.00',
    default_purchase_price: product?.default_purchase_price ?? '0.00',
    min_stock_threshold: String(product?.min_stock_threshold ?? 5),
    is_active: product?.is_active ?? true,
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
  'sku',
  'category',
  'hsn_code',
  'unit',
  'custom_unit',
  'default_tax',
  'default_selling_price',
  'default_purchase_price',
  'min_stock_threshold',
  'is_active',
])

export function ProductFormDrawer({
  product,
  isSaving,
  onClose,
  onSubmit,
}: ProductFormDrawerProps) {
  const { user } = useAuth()
  const queryEnabled = hasModuleAccess(user, 'INVENTORY')
  const isAdmin = isCompanyAdmin(user)
  const isGstRegistered = user?.company?.is_gst_registered ?? false
  const taxRatesQuery = useQuery({
    queryKey: ['tax-rates', user?.id],
    queryFn: listTaxRates,
    enabled: queryEnabled,
    staleTime: 5 * 60 * 1000,
  })
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: getDefaults(product, isGstRegistered),
  })
  const [submitError, setSubmitError] = useState<string | null>(null)
  const unitValue = watch('unit')

  useEffect(() => {
    reset(getDefaults(product, isGstRegistered))
    setSubmitError(null)
  }, [isGstRegistered, product, reset])

  const submitForm = handleSubmit(async (values) => {
    setSubmitError(null)
    const payload: ProductPayload = {
      name: values.name,
      sku: values.sku.trim().toUpperCase(),
      hsn_code: values.hsn_code.trim() || null,
      category: values.category.trim(),
      unit:
        values.unit === 'CUSTOM'
          ? values.custom_unit.trim()
          : values.unit,
      default_tax: values.default_tax === '' ? null : Number(values.default_tax),
      min_stock_threshold: values.min_stock_threshold,
      default_selling_price: values.default_selling_price,
      ...(isAdmin
        ? { default_purchase_price: values.default_purchase_price }
        : {}),
      ...(product ? { is_active: values.is_active } : {}),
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
          setError(field as FieldPath<ProductFormInput>, {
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
        aria-label="Close product form"
        className="absolute inset-0 cursor-default"
        disabled={isSaving}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="product-drawer-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="product-drawer-title"
            >
              {product ? 'Edit product' : 'Add product'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Maintain product details, pricing, and stock thresholds.
            </p>
          </div>
          <button
            aria-label="Close product form"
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
                Product identity
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="product-name">Name</label>
                  <input
                    autoComplete="off"
                    className={fieldClass}
                    id="product-name"
                    {...register('name')}
                  />
                  {errors.name && <FieldError message={errors.name.message} />}
                </div>
                <div>
                  <label className={labelClass} htmlFor="product-sku">SKU</label>
                  <input
                    autoComplete="off"
                    className={`${fieldClass} font-mono uppercase`}
                    id="product-sku"
                    {...register('sku', {
                      onChange: (event) => {
                        const value = event.target.value.toUpperCase()
                        event.target.value = value
                        setValue('sku', value, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      },
                    })}
                  />
                  {errors.sku && <FieldError message={errors.sku.message} />}
                </div>
                <div>
                  <label className={labelClass} htmlFor="product-category">
                    Category
                  </label>
                  <input
                    className={fieldClass}
                    id="product-category"
                    {...register('category')}
                  />
                  {errors.category && (
                    <FieldError message={errors.category.message} />
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="product-hsn">HSN code</label>
                  <input
                    className={fieldClass}
                    id="product-hsn"
                    {...register('hsn_code')}
                  />
                  {errors.hsn_code && (
                    <FieldError message={errors.hsn_code.message} />
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="product-unit">Unit</label>
                  <select
                    className={fieldClass}
                    id="product-unit"
                    {...register('unit')}
                  >
                    {units.map((unit) => (
                      <option key={unit} value={unit}>{unit}</option>
                    ))}
                    <option value="CUSTOM">Custom</option>
                  </select>
                  {errors.unit && <FieldError message={errors.unit.message} />}
                </div>
                {unitValue === 'CUSTOM' && (
                  <div>
                    <label className={labelClass} htmlFor="product-custom-unit">
                      Custom unit
                    </label>
                    <input
                      className={fieldClass}
                      id="product-custom-unit"
                      maxLength={30}
                      placeholder="Enter unit"
                      {...register('custom_unit')}
                    />
                    {errors.custom_unit && (
                      <FieldError message={errors.custom_unit.message} />
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Pricing &amp; tax
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="product-tax">
                    Default tax
                  </label>
                  <select
                    className={fieldClass}
                    id="product-tax"
                    {...register('default_tax')}
                  >
                    <option value="">None / Tax Exempt</option>
                    {taxRatesQuery.data?.map((taxRate) => (
                      <option key={taxRate.id} value={taxRate.id}>
                        {taxRate.name} ({taxRate.rate_percent}%)
                      </option>
                    ))}
                  </select>
                  {errors.default_tax && (
                    <FieldError message={errors.default_tax.message} />
                  )}
                  {taxRatesQuery.isLoading && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                      Loading tax rates…
                    </p>
                  )}
                  {taxRatesQuery.isError && (
                    <div className="mt-1 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                      <span role="alert">
                        {parseApiError(taxRatesQuery.error).message}
                      </span>
                      <button
                        className="font-medium underline"
                        onClick={() => void taxRatesQuery.refetch()}
                        type="button"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label className={labelClass} htmlFor="product-selling-price">
                    Selling price
                  </label>
                  <input
                    className={`${fieldClass} tabular-nums`}
                    id="product-selling-price"
                    inputMode="decimal"
                    {...register('default_selling_price')}
                  />
                  {errors.default_selling_price && (
                    <FieldError message={errors.default_selling_price.message} />
                  )}
                </div>
                {isAdmin && (
                  <div>
                    <label className={labelClass} htmlFor="product-purchase-price">
                      Purchase price
                    </label>
                    <input
                      className={`${fieldClass} tabular-nums`}
                      id="product-purchase-price"
                      inputMode="decimal"
                      {...register('default_purchase_price')}
                    />
                    {errors.default_purchase_price && (
                      <FieldError
                        message={errors.default_purchase_price.message}
                      />
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-4 border-t border-slate-200 pt-5 dark:border-[#343942]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Stock &amp; status
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="product-threshold">
                    Minimum stock threshold
                  </label>
                  <input
                    className={`${fieldClass} tabular-nums`}
                    id="product-threshold"
                    inputMode="numeric"
                    {...register('min_stock_threshold')}
                  />
                  {errors.min_stock_threshold && (
                    <FieldError message={errors.min_stock_threshold.message} />
                  )}
                </div>
                {product && (
                  <div className="self-end">
                    <label className="flex items-center gap-2 pb-2 text-sm text-slate-700 dark:text-[#E5E7EB]">
                      <input
                        className="size-4 accent-slate-900 dark:accent-blue-500"
                        type="checkbox"
                        {...register('is_active')}
                      />
                      Active
                    </label>
                    {errors.is_active && (
                      <FieldError message={errors.is_active.message} />
                    )}
                  </div>
                )}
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
              {isSaving ? 'Saving…' : product ? 'Save changes' : 'Create product'}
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

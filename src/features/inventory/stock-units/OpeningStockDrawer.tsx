import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useMemo, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { formatINR, parseApiError } from '../../../lib/format'
import { isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import {
  createOpeningStock,
  listStockUnitProducts,
  listStockUnitWarehouses,
  type OpeningStockPayload,
} from './stockUnitsApi'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const openingStockSchema = z.object({
  product: z.string().regex(/^[1-9]\d*$/, 'Choose a product.'),
  warehouse: z.string(),
  cost_price: z
    .string()
    .regex(/^\d{1,12}(?:\.\d{1,2})?$/, 'Enter a valid amount with up to 2 decimal places.')
    .refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0, 'Cost price cannot be negative.'),
  serial_numbers: z
    .array(z.string().trim().min(1).max(120))
    .min(1, 'Enter at least one serial number.')
    .refine(
      (serials) =>
        new Set(serials.map((serial) => serial.toLocaleLowerCase())).size ===
        serials.length,
      'Serial numbers must be unique.',
    ),
})

type OpeningStockForm = z.infer<typeof openingStockSchema>

function getFieldError(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    const messages = value.filter(
      (item): item is string => typeof item === 'string',
    )
    return messages.length > 0 ? messages.join(' ') : undefined
  }
  return undefined
}

export function OpeningStockDrawer({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canManage = isCompanyAdmin(user)
  const productsQuery = useQuery({
    queryKey: ['products', user?.id, 'stock-unit-options'],
    queryFn: listStockUnitProducts,
    enabled: canManage,
    staleTime: 5 * 60 * 1000,
  })
  const warehousesQuery = useQuery({
    queryKey: ['warehouses', user?.id],
    queryFn: listStockUnitWarehouses,
    enabled: canManage,
    staleTime: 5 * 60 * 1000,
  })
  const warehouses = warehousesQuery.data ?? []
  const products = productsQuery.data ?? []
  const [productSearch, setProductSearch] = useState('')
  const [isProductListOpen, setIsProductListOpen] = useState(false)
  const [duplicateSerialError, setDuplicateSerialError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<OpeningStockForm>({
    resolver: zodResolver(openingStockSchema),
    defaultValues: {
      product: '',
      warehouse: '',
      cost_price: '0.00',
      serial_numbers: [],
    },
  })
  const selectedProductId = watch('product')
  const serialNumbers = watch('serial_numbers') ?? []
  const costPrice = watch('cost_price')
  const selectedProduct = products.find(
    (product) => String(product.id) === selectedProductId,
  )
  const filteredProducts = useMemo(() => {
    const term = productSearch.trim().toLocaleLowerCase()
    if (!term) return products
    return products.filter((product) =>
      `${product.name} ${product.sku ?? ''}`.toLocaleLowerCase().includes(term),
    )
  }, [productSearch, products])
  const stockValue =
    /^\d{1,12}(?:\.\d{1,2})?$/.test(costPrice) &&
    Number.isFinite(Number(costPrice))
      ? formatINR(Number(costPrice) * serialNumbers.length)
      : '—'

  useEffect(() => {
    if (warehouses.length === 1) {
      setValue('warehouse', String(warehouses[0].id), { shouldValidate: true })
    }
  }, [setValue, warehouses])

  useEffect(() => {
    if (selectedProduct?.default_purchase_price) {
      setValue('cost_price', selectedProduct.default_purchase_price, {
        shouldValidate: true,
      })
    }
  }, [selectedProduct, setValue])

  async function submit(values: OpeningStockForm) {
    setSubmitError('')
    setDuplicateSerialError('')
    clearErrors()
    const payload: OpeningStockPayload = {
      product: Number(values.product),
      ...(values.warehouse ? { warehouse: Number(values.warehouse) } : {}),
      cost_price: Number(values.cost_price).toFixed(2),
      serial_numbers: values.serial_numbers.map((serial) => serial.trim()),
    }

    try {
      const created = await createOpeningStock(payload)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stock-units'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['low-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ])
      toast.success(
        `${created.length.toLocaleString('en-IN')} opening stock ${created.length === 1 ? 'unit' : 'units'} added.`,
      )
      onClose()
    } catch (error) {
      const parsed = parseApiError(error)
      setSubmitError(parsed.message)
      toast.error(parsed.message)
      if (typeof parsed.details !== 'object' || parsed.details === null) return

      const fields: Record<string, keyof OpeningStockForm> = {
        product: 'product',
        warehouse: 'warehouse',
        cost_price: 'cost_price',
        serial_numbers: 'serial_numbers',
      }
      for (const [field, detail] of Object.entries(parsed.details)) {
        const formField = fields[field]
        const message = getFieldError(detail)
        if (formField && message) {
          setError(formField, { type: 'server', message })
        }
      }
    }
  }

  function addSerials(text: string) {
    const incoming = text
      .split(/[,\n\t]+/)
      .map((serial) => serial.trim())
      .filter(Boolean)
    if (incoming.length === 0) return

    const seen = new Set(serialNumbers.map((serial) => serial.toLocaleLowerCase()))
    const additions: string[] = []
    let foundDuplicate = false
    for (const serial of incoming) {
      const key = serial.toLocaleLowerCase()
      if (seen.has(key)) {
        foundDuplicate = true
      } else {
        seen.add(key)
        additions.push(serial)
      }
    }
    setValue('serial_numbers', [...serialNumbers, ...additions], {
      shouldDirty: true,
      shouldValidate: true,
    })
    setDuplicateSerialError(
      foundDuplicate ? 'Duplicate serial numbers were skipped.' : '',
    )
    clearErrors('serial_numbers')
  }

  function handleSerialKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const input = event.currentTarget
    addSerials(input.value)
    input.value = ''
  }

  function handleSerialPaste(event: ClipboardEvent<HTMLInputElement>) {
    const pastedText = event.clipboardData.getData('text')
    if (!pastedText) return
    event.preventDefault()
    addSerials(pastedText)
    event.currentTarget.value = ''
  }

  if (!canManage) return null

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close opening stock form"
        className="absolute inset-0 cursor-default"
        disabled={isSubmitting}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="opening-stock-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]" id="opening-stock-title">
              Add opening stock
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Add serialized units to your sellable inventory.
            </p>
          </div>
          <button
            aria-label="Close opening stock form"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            disabled={isSubmitting}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {submitError && (
              <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300" role="alert">
                {submitError}
              </p>
            )}

            <div>
              <label className={labelClass} htmlFor="opening-product">Product</label>
              <div className="relative">
                <input
                  aria-expanded={isProductListOpen}
                  aria-controls="opening-product-options"
                  autoComplete="off"
                  className={fieldClass}
                  id="opening-product"
                  onBlur={() => window.setTimeout(() => setIsProductListOpen(false), 120)}
                  onChange={(event) => {
                    setProductSearch(event.target.value)
                    setValue('product', '', { shouldValidate: true })
                    setIsProductListOpen(true)
                  }}
                  onFocus={() => setIsProductListOpen(true)}
                  placeholder={selectedProduct?.name ?? 'Search product name or SKU'}
                  value={productSearch}
                />
                {isProductListOpen && (
                  <ul
                    className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-sm dark:border-[#343942] dark:bg-[#2A2E35]"
                    id="opening-product-options"
                    role="listbox"
                  >
                    {productsQuery.isLoading ? (
                      <li className="px-3 py-2 text-sm text-slate-500 dark:text-[#9CA3AF]">Loading products…</li>
                    ) : productsQuery.isError ? (
                      <li className="px-3 py-2 text-sm text-rose-700 dark:text-rose-300" role="alert">
                        {parseApiError(productsQuery.error).message}
                      </li>
                    ) : filteredProducts.length === 0 ? (
                      <li className="px-3 py-2 text-sm text-slate-500 dark:text-[#9CA3AF]">No matching products.</li>
                    ) : (
                      filteredProducts.map((product) => (
                        <li key={product.id} role="option" aria-selected={String(product.id) === selectedProductId}>
                          <button
                            className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#343942]"
                            onClick={() => {
                              setValue('product', String(product.id), {
                                shouldDirty: true,
                                shouldValidate: true,
                              })
                              setProductSearch('')
                              setIsProductListOpen(false)
                            }}
                            type="button"
                          >
                            <span className="block font-medium">{product.name}</span>
                            <span className="mt-0.5 block font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">
                              {product.sku || 'No SKU'}
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
              <input type="hidden" {...register('product')} />
              {errors.product && <FieldError message={errors.product.message} />}
              {productsQuery.isError && !isProductListOpen && (
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
                  {parseApiError(productsQuery.error).message}
                </p>
              )}
            </div>

            {warehouses.length > 1 && (
              <div>
                <label className={labelClass} htmlFor="opening-warehouse">Warehouse</label>
                <select className={fieldClass} id="opening-warehouse" {...register('warehouse')}>
                  <option value="">Choose a warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                  ))}
                </select>
                {errors.warehouse && <FieldError message={errors.warehouse.message} />}
              </div>
            )}
            {warehousesQuery.isError && (
              <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">
                {parseApiError(warehousesQuery.error).message}
              </p>
            )}

            <div>
              <label className={labelClass} htmlFor="opening-cost">Cost price per unit</label>
              <input
                className={`${fieldClass} tabular-nums`}
                id="opening-cost"
                inputMode="decimal"
                {...register('cost_price')}
                onBlur={(event) => {
                  const value = event.currentTarget.value
                  if (/^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number.isFinite(Number(value))) {
                    setValue('cost_price', Number(value).toFixed(2), {
                      shouldValidate: true,
                    })
                  }
                }}
              />
              {errors.cost_price && <FieldError message={errors.cost_price.message} />}
            </div>

            <div>
              <label className={labelClass} htmlFor="opening-serial-input">Serial numbers</label>
              <input
                className={fieldClass}
                id="opening-serial-input"
                onKeyDown={handleSerialKeyDown}
                onPaste={handleSerialPaste}
                placeholder="Type a serial and press Enter, or paste a list"
              />
              <input type="hidden" {...register('serial_numbers')} />
              {serialNumbers.length > 0 && (
                <ul aria-label="Serial numbers" className="mt-3 flex flex-wrap gap-1.5">
                  {serialNumbers.map((serial, index) => (
                    <li
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      key={`${serial}-${index}`}
                    >
                      {serial}
                      <button
                        aria-label={`Remove serial number ${serial}`}
                        className="font-sans font-semibold hover:text-rose-700 dark:hover:text-rose-300"
                        onClick={() => {
                          setValue(
                            'serial_numbers',
                            serialNumbers.filter((_, serialIndex) => serialIndex !== index),
                            { shouldDirty: true, shouldValidate: true },
                          )
                        }}
                        type="button"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                  <span className="tabular-nums">{serialNumbers.length.toLocaleString('en-IN')} units</span>
                  {' · Stock value: '}
                  <span className="tabular-nums">{stockValue}</span>
                </p>
                <button
                  className="text-xs font-medium text-slate-600 underline hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]"
                  disabled={serialNumbers.length === 0}
                  onClick={() => {
                    setValue('serial_numbers', [], { shouldDirty: true, shouldValidate: true })
                    setDuplicateSerialError('')
                  }}
                  type="button"
                >
                  Clear all
                </button>
              </div>
              {duplicateSerialError && (
                <FieldError message={duplicateSerialError} />
              )}
              {errors.serial_numbers && (
                <FieldError message={errors.serial_numbers.message} />
              )}
            </div>
          </div>

          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
            <button
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={isSubmitting}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              disabled={isSubmitting || productsQuery.isError || warehousesQuery.isError}
              type="submit"
            >
              {isSubmitting ? 'Adding stock…' : 'Add opening stock'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">{message}</p>
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { listParties, type Party } from '../../parties/partiesApi'
import {
  listProducts,
  type Product,
} from '../../inventory/products/productsApi'
import { listWarehouses } from '../sales/salesApi'
import { SerialNumbersInput } from './SerialNumbersInput'
import {
  confirmPurchaseBill,
  createPurchaseBill,
  getPurchaseBill,
  updateDraftPurchaseBill,
  type PurchaseBill,
  type PurchaseBillPayload,
} from './purchasesApi'

const pageSize = 100
const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]'
const labelClass =
  'mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]'

const lineSchema = z.object({
  product: z.number().int().positive('Choose a product.'),
  product_name: z.string(),
  warehouse: z.number().int().min(0),
  description: z.string(),
  quantity: z
    .number()
    .int()
    .min(1, 'Quantity must be at least one.')
    .max(4294967295, 'Quantity exceeds the supported maximum.'),
  unit_price: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{0,2})?$/, 'Enter a unit price with up to 2 decimals.')
    .refine(
      (value) => Number.isFinite(Number(value)) && Number(value) <= 999999999999.99,
      'Unit price exceeds the supported maximum.',
    ),
  tax_rate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(?:\.\d{0,2})?$/, 'Enter a tax rate with up to 2 decimals.')
    .refine((value) => Number(value) <= 999.99, 'Tax rate cannot exceed 999.99%.'),
  serial_numbers: z.array(z.string().trim().min(1).max(120)),
})

const purchaseBillFormSchema = z
  .object({
    vendor: z.number().int().positive('Choose a vendor.'),
    vendor_bill_no: z
      .string()
      .trim()
      .min(1, 'Vendor bill number is required.')
      .max(100, 'Vendor bill number must be 100 characters or fewer.'),
    bill_date: z.iso.date('Enter a valid bill date.'),
    due_date: z.iso.date('Enter a valid due date.'),
    tax_type: z.enum(['INTRA_STATE', 'INTER_STATE', 'NONE']),
    notes: z.string(),
    items: z.array(lineSchema).min(1, 'Add at least one product.'),
  })
  .superRefine((values, context) => {
    if (values.due_date < values.bill_date) {
      context.addIssue({
        code: 'custom',
        path: ['due_date'],
        message: 'Due date cannot be before the bill date.',
      })
    }

    const seenSerials = new Set<string>()
    values.items.forEach((item, index) => {
      item.serial_numbers.forEach((serial) => {
        const key = serial.trim().toLocaleLowerCase()
        if (seenSerials.has(key)) {
          context.addIssue({
            code: 'custom',
            path: ['items', index, 'serial_numbers'],
            message: `Serial number "${serial}" is duplicated in this bill.`,
          })
        }
        seenSerials.add(key)
      })
    })
  })

type PurchaseBillFormValues = z.infer<typeof purchaseBillFormSchema>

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

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const result = new Date(Date.UTC(year, month - 1, day))
  result.setUTCDate(result.getUTCDate() + days)
  return [
    result.getUTCFullYear(),
    String(result.getUTCMonth() + 1).padStart(2, '0'),
    String(result.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function getDefaults(isGstRegistered: boolean | undefined): PurchaseBillFormValues {
  const today = getTodayInIndia()
  return {
    vendor: 0,
    vendor_bill_no: '',
    bill_date: today,
    due_date: today,
    tax_type: isGstRegistered === false ? 'NONE' : 'INTRA_STATE',
    notes: '',
    items: [
      {
        product: 0,
        product_name: '',
        warehouse: 0,
        description: '',
        quantity: 1,
        unit_price: '',
        tax_rate: '0',
        serial_numbers: [],
      },
    ],
  }
}

function getBillDefaults(bill: PurchaseBill): PurchaseBillFormValues {
  return {
    vendor: bill.vendor,
    vendor_bill_no: bill.vendor_bill_no ?? '',
    bill_date: bill.bill_date,
    due_date: bill.due_date,
    tax_type: bill.tax_type,
    notes: bill.notes ?? '',
    items: bill.items.map((item) => ({
      product: item.product,
      product_name: item.product_name,
      warehouse: item.warehouse ?? 0,
      description: item.description ?? '',
      quantity: item.quantity,
      unit_price: item.unit_price ?? '',
      tax_rate: item.tax_rate ?? '0',
      serial_numbers: item.serial_numbers ?? [],
    })),
  }
}

async function listAllProducts(): Promise<Product[]> {
  const first = await listProducts({ page: 1, page_size: pageSize })
  const rest = await Promise.all(
    Array.from(
      { length: Math.max(first.pagination.total_pages - 1, 0) },
      (_, index) => listProducts({ page: index + 2, page_size: pageSize }),
    ),
  )
  return [...first.results, ...rest.flatMap((page) => page.results)]
}

async function listAllVendors(): Promise<Party[]> {
  const partyTypes = ['VENDOR', 'BOTH'] as const
  const partiesByType = await Promise.all(
    partyTypes.map(async (party_type) => {
      const first = await listParties({
        page: 1,
        page_size: pageSize,
        party_type,
        is_active: true,
      })
      const rest = await Promise.all(
        Array.from(
          { length: Math.max(first.pagination.total_pages - 1, 0) },
          (_, index) =>
            listParties({
              page: index + 2,
              page_size: pageSize,
              party_type,
              is_active: true,
            }),
        ),
      )
      return [...first.results, ...rest.flatMap((page) => page.results)]
    }),
  )
  return [...new Map(partiesByType.flat().map((party) => [party.id, party])).values()]
}

function calculatePreview(
  values: PurchaseBillFormValues,
): { subtotal: number; cgst: number; sgst: number; igst: number; total: number } {
  const result = values.items.reduce(
    (totals, item) => {
      const price = Number(item.unit_price)
      const rate = Number(item.tax_rate)
      const base = item.quantity * (Number.isFinite(price) ? price : 0)
      const tax = base * (Number.isFinite(rate) ? rate : 0) / 100
      totals.subtotal += base
      if (values.tax_type === 'INTRA_STATE') {
        totals.cgst += tax / 2
        totals.sgst += tax / 2
      } else if (values.tax_type === 'INTER_STATE') {
        totals.igst += tax
      }
      return totals
    },
    { subtotal: 0, cgst: 0, sgst: 0, igst: 0 },
  )
  return {
    ...result,
    total: result.subtotal + result.cgst + result.sgst + result.igst,
  }
}

function toPayload(values: PurchaseBillFormValues): PurchaseBillPayload {
  return {
    vendor: values.vendor,
    vendor_bill_no: values.vendor_bill_no.trim(),
    bill_date: values.bill_date,
    due_date: values.due_date,
    tax_type: values.tax_type,
    notes: values.notes.trim(),
    items: values.items.map((item) => ({
      product: item.product,
      warehouse: item.warehouse > 0 ? item.warehouse : null,
      description: item.description.trim(),
      quantity: item.quantity,
      unit_price: Number(item.unit_price).toFixed(2),
      tax_rate: Number(item.tax_rate).toFixed(2),
      serial_numbers: item.serial_numbers.map((serial) => serial.trim()),
    })),
  }
}

function FormError({ message }: { message: string }) {
  return (
    <p
      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
      role="alert"
    >
      {message}
    </p>
  )
}

function getErrorMessage(error: unknown): string {
  return parseApiError(error).message
}

export function PurchaseBillFormPage() {
  const { id: routeId } = useParams()
  const invoiceId = routeId ? Number(routeId) : undefined
  const isEditing = invoiceId !== undefined
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const dueDateManuallyEdited = useRef(false)
  const isAuthorized = hasModuleAccess(user, 'BILLING')
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<PurchaseBillFormValues>({
    resolver: zodResolver(purchaseBillFormSchema),
    defaultValues: getDefaults(user?.company?.is_gst_registered),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'items' })
  const watchedItems = useWatch({ control, name: 'items' }) ?? []
  const watchedBillDate = watch('bill_date')
  const watchedVendorId = watch('vendor')
  const watchedTaxType = watch('tax_type')
  const vendorsQuery = useQuery({
    queryKey: ['purchase-bill-vendors', user?.id],
    queryFn: listAllVendors,
    enabled: isAuthorized,
    staleTime: 5 * 60 * 1000,
  })
  const productsQuery = useQuery({
    queryKey: ['purchase-bill-products', user?.id],
    queryFn: listAllProducts,
    enabled: isAuthorized,
    staleTime: 5 * 60 * 1000,
  })
  const warehousesQuery = useQuery({
    queryKey: ['warehouses', user?.id],
    queryFn: listWarehouses,
    enabled: isAuthorized,
    staleTime: 5 * 60 * 1000,
  })
  const billQuery = useQuery({
    queryKey: ['purchase-bill', invoiceId],
    queryFn: () => getPurchaseBill(invoiceId as number),
    enabled: isAuthorized && isEditing && Number.isSafeInteger(invoiceId) && (invoiceId ?? 0) > 0,
  })
  const vendors = vendorsQuery.data ?? []
  const products = productsQuery.data ?? []
  const warehouses = warehousesQuery.data?.results ?? []
  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  )
  const preview = calculatePreview({
    ...getValues(),
    items: watchedItems,
    tax_type: watchedTaxType,
  })
  const saveMutation = useMutation({
    mutationFn: (payload: PurchaseBillPayload) =>
      isEditing && invoiceId
        ? updateDraftPurchaseBill(invoiceId, payload)
        : createPurchaseBill(payload),
  })
  const confirmMutation = useMutation({ mutationFn: confirmPurchaseBill })

  useEffect(() => {
    if (billQuery.data) {
      if (billQuery.data.status !== 'DRAFT') {
        toast.error('Only draft purchase bills can be edited.')
        navigate(`/purchases/${billQuery.data.id}`, { replace: true })
        return
      }
      reset(getBillDefaults(billQuery.data))
    }
  }, [billQuery.data, navigate, reset])

  useEffect(() => {
    if (warehouses.length !== 1) return
    watchedItems.forEach((item, index) => {
      if (item && item.warehouse !== warehouses[0].id) {
        setValue(`items.${index}.warehouse`, warehouses[0].id, {
          shouldDirty: false,
        })
      }
    })
  }, [warehouses, setValue, watchedItems])

  useEffect(() => {
    if (isEditing || dueDateManuallyEdited.current) return
    const vendor = vendors.find((item) => item.id === watchedVendorId)
    if (!vendor || !watchedBillDate) return
    const suggestion = addDays(watchedBillDate, vendor.payment_terms_days ?? 0)
    setValue('due_date', suggestion, { shouldDirty: false })
  }, [isEditing, setValue, vendors, watchedBillDate, watchedVendorId])

  useEffect(() => {
    const productId = Number(searchParams.get('product'))
    if (!Number.isSafeInteger(productId) || productId <= 0 || isEditing) return
    const product = productsById.get(productId)
    if (!product || !watchedItems[0] || watchedItems[0].product !== 0) return
    setValue('items.0.product', product.id, { shouldDirty: false })
    setValue('items.0.product_name', product.name, { shouldDirty: false })
    if (typeof product.default_purchase_price === 'string') {
      setValue('items.0.unit_price', product.default_purchase_price, {
        shouldDirty: false,
      })
    } else {
      setValue('items.0.unit_price', '', { shouldDirty: false })
    }
    if (typeof product.default_tax_percent === 'string') {
      setValue('items.0.tax_rate', product.default_tax_percent, {
        shouldDirty: false,
      })
    }
  }, [isEditing, productsById, searchParams, setValue, watchedItems])

  if (!isAuthorized) return null

  if (isEditing && (!Number.isSafeInteger(invoiceId) || (invoiceId ?? 0) <= 0)) {
    return <Navigate to="/purchases" replace />
  }

  if (isEditing && billQuery.isLoading) {
    return (
      <div aria-busy="true" className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Loading purchase bill…
      </div>
    )
  }

  if (isEditing && billQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <FormError message={getErrorMessage(billQuery.error)} />
        <Link className="text-sm font-medium text-slate-700 hover:underline dark:text-[#E5E7EB]" to="/purchases">
          Back to purchase bills
        </Link>
      </div>
    )
  }

  async function saveBill(values: PurchaseBillFormValues, shouldConfirm: boolean) {
    setSubmitError(null)
    if (warehouses.length > 0 && values.items.some((item) => item.warehouse <= 0)) {
      setSubmitError('Choose a warehouse for every product line.')
      return
    }

    let savedBill: PurchaseBill
    try {
      savedBill = await saveMutation.mutateAsync(toPayload(values))
    } catch (error) {
      setSubmitError(getErrorMessage(error))
      return
    }

    await invalidatePurchaseBillQueries(queryClient, savedBill.id)
    if (!shouldConfirm) {
      toast.success(isEditing ? 'Purchase bill draft updated.' : 'Purchase bill draft saved.')
      navigate(`/purchases/${savedBill.id}`)
      return
    }

    try {
      await confirmMutation.mutateAsync(savedBill.id)
      await invalidatePurchaseBillQueries(queryClient, savedBill.id)
      toast.success('Purchase bill confirmed.')
      navigate(`/purchases/${savedBill.id}`)
    } catch (error) {
      const message = getErrorMessage(error)
      toast.error(message)
      navigate(`/purchases/${savedBill.id}`, {
        state: { actionError: message },
      })
    }
  }

  const serialMismatch = watchedItems.some(
    (item) => item && item.serial_numbers.length !== item.quantity,
  )
  const isSaving = saveMutation.isPending || confirmMutation.isPending
  const lookupsUnavailable =
    vendorsQuery.isError || productsQuery.isError || warehousesQuery.isError
  const lookupsLoading =
    vendorsQuery.isLoading || productsQuery.isLoading || warehousesQuery.isLoading

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]" to="/purchases">
            <ArrowLeft aria-hidden="true" size={14} /> Purchase bills
          </Link>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            {isEditing ? 'Edit purchase bill draft' : 'New purchase bill'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Add the vendor bill details and serialized products.
          </p>
        </div>
      </header>

      {vendorsQuery.isError && (
        <div className="space-y-2">
          <FormError message={`Could not load vendors: ${getErrorMessage(vendorsQuery.error)}`} />
          <button className="text-xs font-medium underline" onClick={() => void vendorsQuery.refetch()} type="button">Retry vendor lookup</button>
        </div>
      )}
      {productsQuery.isError && (
        <div className="space-y-2">
          <FormError message={`Could not load products: ${getErrorMessage(productsQuery.error)}`} />
          <button className="text-xs font-medium underline" onClick={() => void productsQuery.refetch()} type="button">Retry product lookup</button>
        </div>
      )}
      {warehousesQuery.isError && (
        <div className="space-y-2">
          <FormError message={`Could not load warehouses: ${getErrorMessage(warehousesQuery.error)}`} />
          <button className="text-xs font-medium underline" onClick={() => void warehousesQuery.refetch()} type="button">Retry warehouse lookup</button>
        </div>
      )}
      {submitError && <FormError message={submitError} />}
      {errors.items?.root?.message && <FormError message={errors.items.root.message} />}

      <form
        className="space-y-5"
        onSubmit={handleSubmit((values) => saveBill(values, false))}
      >
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Bill details</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="purchase-vendor">Vendor</label>
              <select
                className={fieldClass}
                id="purchase-vendor"
                {...register('vendor', { valueAsNumber: true })}
              >
                <option value={0}>Choose a vendor</option>
                {isEditing && billQuery.data &&
                  !vendors.some((vendor) => vendor.id === billQuery.data?.vendor) && (
                    <option value={billQuery.data.vendor}>{billQuery.data.vendor_name}</option>
                  )}
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
                ))}
              </select>
              {errors.vendor && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.vendor.message}</p>}
            </div>
            <div>
              <label className={labelClass} htmlFor="vendor-bill-number">Vendor bill number</label>
              <input className={`${fieldClass} tabular-nums`} id="vendor-bill-number" maxLength={100} {...register('vendor_bill_no')} />
              {errors.vendor_bill_no && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.vendor_bill_no.message}</p>}
            </div>
            <div>
              <label className={labelClass} htmlFor="purchase-tax-type">Tax type</label>
              <select className={fieldClass} id="purchase-tax-type" {...register('tax_type')}>
                <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                <option value="INTER_STATE">Inter-State (IGST)</option>
                <option value="NONE">No tax</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="purchase-bill-date">Bill date</label>
              <input className={fieldClass} id="purchase-bill-date" type="date" {...register('bill_date')} />
              {errors.bill_date && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.bill_date.message}</p>}
            </div>
            <div>
              <label className={labelClass} htmlFor="purchase-due-date">Due date</label>
              <input
                className={fieldClass}
                id="purchase-due-date"
                type="date"
                {...register('due_date', {
                  onChange: () => {
                    dueDateManuallyEdited.current = true
                  },
                })}
              />
              {errors.due_date && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{errors.due_date.message}</p>}
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <label className={labelClass} htmlFor="purchase-notes">Notes</label>
              <input className={fieldClass} id="purchase-notes" {...register('notes')} />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-[#343942]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Products</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">Enter one serial number for each unit in the bill.</p>
            </div>
            <button
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={lookupsLoading}
              onClick={() => append({
                product: 0,
                product_name: '',
                warehouse: warehouses.length === 1 ? warehouses[0].id : 0,
                description: '',
                quantity: 1,
                unit_price: '',
                tax_rate: '0',
                serial_numbers: [],
              })}
              type="button"
            >
              <Plus aria-hidden="true" size={15} /> Add product
            </button>
          </div>
          <div className="space-y-4 p-4">
            {fields.map((field, index) => {
              const selectedProductId = watchedItems[index]?.product ?? 0
              const selectedProduct = productsById.get(selectedProductId)
              const itemErrors = errors.items?.[index]
              return (
                <article className="rounded-md border border-slate-200 p-3 dark:border-[#343942] sm:p-4" key={field.id}>
                  <div className={`grid gap-3 ${warehouses.length > 1 ? 'sm:grid-cols-2 lg:grid-cols-6' : 'sm:grid-cols-2 lg:grid-cols-5'}`}>
                    <div className="sm:col-span-2">
                      <label className={labelClass} htmlFor={`purchase-product-${index}`}>Product</label>
                      <select
                        className={fieldClass}
                        id={`purchase-product-${index}`}
                        {...register(`items.${index}.product`, {
                          valueAsNumber: true,
                          onChange: (event) => {
                            const productId = Number(event.target.value)
                            const product = productsById.get(productId)
                            setValue(`items.${index}.product_name`, product?.name ?? '')
                            setValue(
                              `items.${index}.unit_price`,
                              typeof product?.default_purchase_price === 'string'
                                ? product.default_purchase_price
                                : '',
                            )
                            if (typeof product?.default_tax_percent === 'string') {
                              setValue(`items.${index}.tax_rate`, product.default_tax_percent)
                            }
                          },
                        })}
                      >
                        <option value={0}>Choose a product</option>
                        {selectedProductId > 0 && !selectedProduct && (
                          <option value={selectedProductId}>{watchedItems[index]?.product_name}</option>
                        )}
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name}{product.sku ? ` · ${product.sku}` : ''}
                          </option>
                        ))}
                      </select>
                      {itemErrors?.product && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{itemErrors.product.message}</p>}
                    </div>
                    {warehouses.length > 1 && (
                      <div>
                        <label className={labelClass} htmlFor={`purchase-warehouse-${index}`}>Warehouse</label>
                        <select
                          className={fieldClass}
                          id={`purchase-warehouse-${index}`}
                          {...register(`items.${index}.warehouse`, { valueAsNumber: true })}
                        >
                          <option value={0}>Choose</option>
                          {warehouses.map((warehouse) => (
                            <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className={labelClass} htmlFor={`purchase-quantity-${index}`}>Quantity</label>
                      <input
                        className={`${fieldClass} text-right tabular-nums`}
                        id={`purchase-quantity-${index}`}
                        min={1}
                        type="number"
                        {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                      />
                      {itemErrors?.quantity && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{itemErrors.quantity.message}</p>}
                    </div>
                    <div>
                      <label className={labelClass} htmlFor={`purchase-price-${index}`}>Unit price</label>
                      <input
                        className={`${fieldClass} text-right tabular-nums`}
                        id={`purchase-price-${index}`}
                        inputMode="decimal"
                        placeholder="0.00"
                        {...register(`items.${index}.unit_price`)}
                      />
                      {itemErrors?.unit_price && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{itemErrors.unit_price.message}</p>}
                    </div>
                    <div>
                      <label className={labelClass} htmlFor={`purchase-tax-rate-${index}`}>Tax %</label>
                      <input
                        className={`${fieldClass} text-right tabular-nums`}
                        id={`purchase-tax-rate-${index}`}
                        inputMode="decimal"
                        {...register(`items.${index}.tax_rate`)}
                      />
                      {itemErrors?.tax_rate && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{itemErrors.tax_rate.message}</p>}
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className={labelClass} htmlFor={`purchase-description-${index}`}>Description</label>
                      <input className={fieldClass} id={`purchase-description-${index}`} {...register(`items.${index}.description`)} />
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        aria-label={`Remove product line ${index + 1}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
                        disabled={fields.length <= 1}
                        onClick={() => remove(index)}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" size={14} /> Remove
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-4 dark:border-[#343942]">
                    <Controller
                      control={control}
                      name={`items.${index}.serial_numbers`}
                      render={({ field: serialField }) => (
                        <SerialNumbersInput
                          allSerialNumbers={watchedItems.map((item) => item?.serial_numbers ?? [])}
                          onChange={serialField.onChange}
                          onMatchQuantity={(quantity) =>
                            setValue(`items.${index}.quantity`, quantity, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                          quantity={watchedItems[index]?.quantity ?? 1}
                          rowIndex={index}
                          value={serialField.value ?? []}
                        />
                      )}
                    />
                    {itemErrors?.serial_numbers?.message && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">
                        {itemErrors.serial_numbers.message}
                      </p>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="ml-auto max-w-md rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Bill summary preview</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
              <dt>Subtotal</dt><dd className="text-right tabular-nums">{formatINR(preview.subtotal)}</dd>
            </div>
            {watchedTaxType === 'INTRA_STATE' ? (
              <>
                <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                  <dt>CGST</dt><dd className="text-right tabular-nums">{formatINR(preview.cgst)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                  <dt>SGST</dt><dd className="text-right tabular-nums">{formatINR(preview.sgst)}</dd>
                </div>
              </>
            ) : watchedTaxType === 'INTER_STATE' ? (
              <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                <dt>IGST</dt><dd className="text-right tabular-nums">{formatINR(preview.igst)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
              <dt>Grand total</dt><dd className="text-right tabular-nums">{formatINR(preview.total)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500 dark:text-[#9CA3AF]">Preview only. Saved totals are calculated by the server.</p>
        </section>

        <footer className="flex flex-wrap justify-end gap-2">
          <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]" to={isEditing ? `/purchases/${invoiceId}` : '/purchases'}>
            Back
          </Link>
          <button
            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            disabled={isSaving || lookupsLoading || lookupsUnavailable}
            type="submit"
          >
            {isSaving ? 'Saving…' : 'Save Draft'}
          </button>
          <button
            className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            disabled={isSaving || lookupsLoading || lookupsUnavailable || serialMismatch}
            onClick={handleSubmit((values) => saveBill(values, true))}
            type="button"
          >
            {isSaving ? 'Saving…' : 'Save & Confirm'}
          </button>
        </footer>
      </form>

      {lookupsLoading && (
        <p aria-live="polite" className="flex items-center justify-end gap-2 text-xs text-slate-500 dark:text-[#9CA3AF]">
          <LoaderCircle aria-hidden="true" className="animate-spin" size={14} /> Loading vendors, products, and warehouses…
        </p>
      )}
    </div>
  )
}

async function invalidatePurchaseBillQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  id: number,
) {
  await Promise.all(
    [
      ['purchase-bills'],
      ['purchase-bill', id],
      ['stock-units'],
      ['products'],
      ['low-stock'],
      ['dashboard'],
      ['parties'],
      ['reports'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )
}

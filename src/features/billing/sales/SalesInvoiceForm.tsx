import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState, useDeferredValue } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import {
  createSalesInvoice,
  findAvailableStockUnitBySerial,
  getSalesInvoice,
  listAvailableStockUnits,
  listCustomerParties,
  listProducts,
  listWarehouses,
  updateDraftSalesInvoice,
  type AvailableStockUnit,
  type SalesInvoice,
  type SalesInvoicePayload,
} from './salesApi'

const pageSize = 50

const lineSchema = z.object({
  product: z.number().int().positive('Choose a product.'),
  product_name: z.string(),
  description: z.string(),
  quantity: z
    .number()
    .int()
    .min(1, 'Quantity must be at least one.')
    .max(4294967295, 'Quantity exceeds the supported maximum.'),
  unit_price: z
    .number()
    .finite()
    .min(0, 'Unit price cannot be negative.')
    .max(999999999999.99, 'Unit price exceeds the supported maximum.')
    .refine((value) => hasTwoDecimalPlaces(value), 'Use up to 2 decimal places.'),
  tax_rate: z
    .number()
    .finite()
    .min(0, 'Tax rate cannot be negative.')
    .max(999.99, 'Tax rate exceeds the supported maximum.')
    .refine((value) => hasTwoDecimalPlaces(value), 'Use up to 2 decimal places.'),
  stock_unit_ids: z.array(z.number().int().positive()),
})

const salesInvoiceFormSchema = z
  .object({
    customer: z.number().int().positive('Choose a customer.'),
    invoice_date: z.iso.date('Enter a valid invoice date.'),
    due_date: z.iso.date('Enter a valid due date.'),
    tax_type: z.enum(['INTRA_STATE', 'INTER_STATE', 'NONE']),
    notes: z.string(),
    items: z.array(lineSchema).min(1, 'Add at least one product.'),
  })
  .superRefine((values, context) => {
    if (values.due_date < values.invoice_date) {
      context.addIssue({
        code: 'custom',
        path: ['due_date'],
        message: 'Due date cannot be before the invoice date.',
      })
    }

    const assignedUnitIds = new Set<number>()
    values.items.forEach((item, index) => {
      item.stock_unit_ids.forEach((stockUnitId) => {
        if (assignedUnitIds.has(stockUnitId)) {
          context.addIssue({
            code: 'custom',
            path: ['items', index, 'stock_unit_ids'],
            message: 'A stock unit can only be assigned to one invoice line.',
          })
        }
        assignedUnitIds.add(stockUnitId)
      })
    })
  })

type SalesInvoiceFormValues = z.infer<typeof salesInvoiceFormSchema>

interface SalesInvoiceFormProps {
  invoiceId?: number
}

function hasTwoDecimalPlaces(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
}

function parseDecimal(value: string | null | undefined): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function formatDecimal(value: number): string {
  return value.toFixed(2)
}

function getTodayInIndia(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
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

function getDefaults(isGstRegistered: boolean | undefined): SalesInvoiceFormValues {
  const invoiceDate = getTodayInIndia()
  return {
    customer: 0,
    invoice_date: invoiceDate,
    due_date: invoiceDate,
    tax_type: isGstRegistered === false ? 'NONE' : 'INTRA_STATE',
    notes: '',
    items: [
      {
        product: 0,
        product_name: '',
        description: '',
        quantity: 1,
        unit_price: 0,
        tax_rate: 0,
        stock_unit_ids: [],
      },
    ],
  }
}

function getNumericStockUnitIds(value: unknown): number[] | null {
  if (
    !Array.isArray(value) ||
    !value.every(
      (unitId): unitId is number =>
        typeof unitId === 'number' && Number.isInteger(unitId) && unitId > 0,
    )
  ) {
    return null
  }
  return value
}

function getInvoiceDefaults(invoice: SalesInvoice): SalesInvoiceFormValues {
  return {
    customer: invoice.customer,
    invoice_date: invoice.invoice_date,
    due_date: invoice.due_date,
    tax_type: invoice.tax_type,
    notes: invoice.notes ?? '',
    items: invoice.items.map((item) => ({
      product: item.product,
      product_name: item.product_name,
      description: item.description ?? '',
      quantity: item.quantity,
      unit_price: parseDecimal(item.unit_price) ?? 0,
      tax_rate: parseDecimal(item.tax_rate) ?? 0,
      stock_unit_ids: getNumericStockUnitIds(item.stock_unit_ids) ?? [],
    })),
  }
}

function InvoiceFormError({ message }: { message: string }) {
  return (
    <p
      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
      role="alert"
    >
      {message}
    </p>
  )
}

function PaginationButtons({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-[#9CA3AF]">
      <button
        className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:hover:bg-[#2A2E35]"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        type="button"
      >
        Previous
      </button>
      <span className="tabular-nums">
        Page {page.toLocaleString('en-IN')} of {totalPages.toLocaleString('en-IN')}
      </span>
      <button
        className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:hover:bg-[#2A2E35]"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        type="button"
      >
        Next
      </button>
    </div>
  )
}

function StockUnitPicker({
  productId,
  quantity,
  selectedIds,
  disabledIds,
  disabled,
  userId,
  inventoryEnabled,
  onChange,
}: {
  productId: number
  quantity: number
  selectedIds: number[]
  disabledIds: Set<number>
  disabled: boolean
  userId: number | string | undefined
  inventoryEnabled: boolean
  onChange: (ids: number[]) => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [warehouseId, setWarehouseId] = useState('')
  const deferredSearch = useDeferredValue(search.trim())
  const warehousesQuery = useQuery({
    queryKey: ['warehouses', userId],
    queryFn: listWarehouses,
    enabled: inventoryEnabled,
    staleTime: 5 * 60 * 1000,
  })
  const warehouses = warehousesQuery.data?.results ?? []
  const selectedWarehouseId =
    warehouses.length === 1 ? String(warehouses[0].id) : warehouseId

  useEffect(() => {
    setWarehouseId(warehouses.length === 1 ? String(warehouses[0].id) : '')
  }, [warehouses])

  const stockUnitsQuery = useQuery({
    queryKey: [
      'stock-units',
      userId,
      productId,
      deferredSearch,
      page,
      selectedWarehouseId,
    ],
    queryFn: () =>
      listAvailableStockUnits({
        page,
        page_size: pageSize,
        product: productId,
        status: 'IN_STOCK',
        ...(deferredSearch ? { search: deferredSearch } : {}),
        ...(selectedWarehouseId
          ? { warehouse: Number(selectedWarehouseId) }
          : {}),
      }),
    enabled:
      inventoryEnabled && productId > 0 && !warehousesQuery.isLoading,
  })

  const unitById = useMemo(
    () =>
      new Map(
        (stockUnitsQuery.data?.results ?? []).map((stockUnit) => [
          stockUnit.id,
          stockUnit,
        ]),
      ),
    [stockUnitsQuery.data?.results],
  )

  function toggleStockUnit(stockUnit: AvailableStockUnit, checked: boolean) {
    onChange(
      checked
        ? [...new Set([...selectedIds, stockUnit.id])]
        : selectedIds.filter((id) => id !== stockUnit.id),
    )
  }

  if (productId <= 0) {
    return (
      <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
        Choose a product before selecting serialized stock units.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search serial numbers"
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[180px] sm:flex-1"
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder="Search serial number"
          value={search}
        />
        {warehouses.length > 1 && (
          <select
            aria-label="Filter stock units by warehouse"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[170px] sm:w-auto"
            onChange={(event) => {
              setWarehouseId(event.target.value)
              setPage(1)
            }}
            value={warehouseId}
          >
            <option value="">All warehouses</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 dark:border-[#343942]">
        {warehousesQuery.isError ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <p className="text-xs text-rose-700 dark:text-rose-300">
              {parseApiError(warehousesQuery.error).message}
            </p>
            <button
              className="text-xs font-medium underline"
              onClick={() => void warehousesQuery.refetch()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : stockUnitsQuery.isLoading ? (
          <p className="px-3 py-3 text-xs text-slate-500 dark:text-[#9CA3AF]">
            Loading available stock units…
          </p>
        ) : stockUnitsQuery.isError ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <p className="text-xs text-rose-700 dark:text-rose-300">
              {parseApiError(stockUnitsQuery.error).message}
            </p>
            <button
              className="text-xs font-medium underline"
              onClick={() => void stockUnitsQuery.refetch()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : !stockUnitsQuery.data?.results.length ? (
          <p className="px-3 py-3 text-xs text-slate-500 dark:text-[#9CA3AF]">
            No available stock units match this product and filter.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-[#343942]">
            {stockUnitsQuery.data.results.map((stockUnit) => {
              const checked = selectedIds.includes(stockUnit.id)
              const assignedElsewhere = disabledIds.has(stockUnit.id)
              return (
                <li key={stockUnit.id}>
                  <label className="flex cursor-pointer items-start gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-[#2A2E35]">
                    <input
                      checked={checked}
                      disabled={disabled || assignedElsewhere}
                      onChange={(event) =>
                        toggleStockUnit(stockUnit, event.target.checked)
                      }
                      type="checkbox"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-800 tabular-nums dark:text-[#E5E7EB]">
                        {stockUnit.serial_number}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {stockUnit.warehouse_name}
                        {assignedElsewhere ? ' · Assigned to another line' : ''}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
          Selected {selectedIds.length.toLocaleString('en-IN')} / Qty{' '}
          {quantity.toLocaleString('en-IN')}
          {selectedIds.length !== 0 && (
            <span className="ml-1 text-slate-400 dark:text-[#9CA3AF]">
              ({selectedIds.map((id) => unitById.get(id)?.serial_number ?? `#${id}`).join(', ')})
            </span>
          )}
        </p>
        {stockUnitsQuery.data && (
          <PaginationButtons
            onChange={setPage}
            page={page}
            totalPages={stockUnitsQuery.data.pagination.total_pages}
          />
        )}
      </div>
      {selectedIds.length > 0 && (
        <ul aria-label="Selected stock units" className="flex flex-wrap gap-2">
          {selectedIds.map((id) => (
            <li
              className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-[#343942] dark:bg-[#2A2E35]"
              key={id}
            >
              <span className="tabular-nums text-slate-700 dark:text-[#E5E7EB]">
                {unitById.get(id)?.serial_number ?? `Stock unit #${id}`}
              </span>
              <button
                aria-label={`Remove stock unit ${unitById.get(id)?.serial_number ?? id}`}
                className="font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50 dark:text-[#9CA3AF] dark:hover:text-rose-300"
                disabled={disabled}
                onClick={() =>
                  onChange(selectedIds.filter((unitId) => unitId !== id))
                }
                type="button"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function calculatePreview(
  values: SalesInvoiceFormValues,
): {
  subtotal: number
  cgst: number
  sgst: number
  igst: number
  tax: number
  grandTotal: number
} {
  const subtotal = values.items.reduce(
    (total, item) => total + item.quantity * (Number.isFinite(item.unit_price) ? item.unit_price : 0),
    0,
  )
  const taxParts = values.items.reduce(
    (totals, item) => {
      const base =
        item.quantity *
        (Number.isFinite(item.unit_price) ? item.unit_price : 0)
      const rate = Number.isFinite(item.tax_rate) ? item.tax_rate : 0
      if (values.tax_type === 'INTRA_STATE') {
        const halfTax = Math.round((base * rate) / 2) / 100
        totals.cgst += halfTax
        totals.sgst += halfTax
      } else if (values.tax_type === 'INTER_STATE') {
        totals.igst += Math.round(base * rate) / 100
      }
      return totals
    },
    { cgst: 0, sgst: 0, igst: 0 },
  )
  const tax = taxParts.cgst + taxParts.sgst + taxParts.igst
  return {
    subtotal,
    ...taxParts,
    tax,
    grandTotal: subtotal + tax,
  }
}

function toPayload(values: SalesInvoiceFormValues): SalesInvoicePayload {
  return {
    customer: values.customer,
    invoice_date: values.invoice_date,
    due_date: values.due_date,
    tax_type: values.tax_type,
    notes: values.notes.trim(),
    items: values.items.map((item) => ({
      product: item.product,
      description: item.description.trim(),
      quantity: item.quantity,
      unit_price: formatDecimal(item.unit_price),
      tax_rate: formatDecimal(item.tax_rate),
      stock_unit_ids: item.stock_unit_ids,
    })),
  }
}

async function getEditableInvoiceValues(
  invoice: SalesInvoice,
): Promise<SalesInvoiceFormValues> {
  const values = getInvoiceDefaults(invoice)
  const items = await Promise.all(
    invoice.items.map(async (item, index) => {
      const savedIds = getNumericStockUnitIds(item.stock_unit_ids)
      if (savedIds && savedIds.length > 0) return values.items[index]
      if (item.serial_numbers.length === 0) return values.items[index]

      const matchedUnits = await Promise.all(
        item.serial_numbers.map((serialNumber) =>
          findAvailableStockUnitBySerial(item.product, serialNumber),
        ),
      )
      if (matchedUnits.some((unit) => !unit)) {
        throw new Error(
          `Could not match every saved serial number for ${item.product_name}. The draft was not changed.`,
        )
      }
      const stockUnitIds = matchedUnits.flatMap((unit) =>
        unit ? [unit.id] : [],
      )
      return {
        ...values.items[index],
        stock_unit_ids: stockUnitIds,
      }
    }),
  )
  return { ...values, items }
}

export function SalesInvoiceForm({ invoiceId }: SalesInvoiceFormProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const inventoryEnabled = hasModuleAccess(user, 'INVENTORY')
  const partiesEnabled = hasModuleAccess(user, 'PARTIES')
  const isEditing = invoiceId !== undefined
  const isGstRegistered = user?.company?.is_gst_registered
  const [productSearch, setProductSearch] = useState('')
  const [productPage, setProductPage] = useState(1)
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerPage, setCustomerPage] = useState(1)
  const [assignmentResolutionError, setAssignmentResolutionError] =
    useState<string | null>(null)
  const [isResolvingAssignments, setIsResolvingAssignments] = useState(false)
  const deferredProductSearch = useDeferredValue(productSearch.trim())
  const deferredCustomerSearch = useDeferredValue(customerSearch.trim())
  const invoiceQuery = useQuery({
    queryKey: ['sales-invoice', user?.id, invoiceId],
    queryFn: () => {
      if (invoiceId === undefined) {
        throw new Error('An invoice ID is required to edit a draft.')
      }
      return getSalesInvoice(invoiceId)
    },
    enabled: isEditing,
  })
  const productsQuery = useQuery({
    queryKey: ['products', user?.id, deferredProductSearch, productPage],
    queryFn: () =>
      listProducts({
        page: productPage,
        page_size: pageSize,
        ...(deferredProductSearch ? { search: deferredProductSearch } : {}),
      }),
    enabled: inventoryEnabled,
    staleTime: 60 * 1000,
  })
  const customersQuery = useQuery({
    queryKey: ['sales-invoice-customers', user?.id, deferredCustomerSearch, customerPage],
    queryFn: () =>
      listCustomerParties({
        page: customerPage,
        page_size: pageSize,
        ...(deferredCustomerSearch ? { search: deferredCustomerSearch } : {}),
      }),
    enabled: partiesEnabled,
    staleTime: 60 * 1000,
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SalesInvoiceFormValues>({
    resolver: zodResolver(salesInvoiceFormSchema),
    defaultValues: getDefaults(isGstRegistered),
  })
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  })
  const values = watch()
  const productResults = productsQuery.data?.results ?? []
  const customers = customersQuery.data?.results ?? []
  const preview = calculatePreview(values)

  useEffect(() => {
    if (
      !isEditing ||
      !invoiceQuery.data ||
      invoiceQuery.data.status !== 'DRAFT'
    ) {
      return
    }
    let active = true
    setIsResolvingAssignments(true)
    setAssignmentResolutionError(null)
    if (!inventoryEnabled) {
      reset(getInvoiceDefaults(invoiceQuery.data))
      setAssignmentResolutionError(
        'The Inventory module is required to preserve or edit serialized stock assignments.',
      )
      setIsResolvingAssignments(false)
      return
    }
    void getEditableInvoiceValues(invoiceQuery.data)
      .then((invoiceValues) => {
        if (active) reset(invoiceValues)
      })
      .catch((error: unknown) => {
        if (!active) return
        reset(getInvoiceDefaults(invoiceQuery.data))
        setAssignmentResolutionError(parseApiError(error).message)
      })
      .finally(() => {
        if (active) setIsResolvingAssignments(false)
      })
    return () => {
      active = false
    }
  }, [inventoryEnabled, invoiceQuery.data, isEditing, reset])

  const createMutation = useMutation({
    mutationFn: createSalesInvoice,
    onSuccess: async (invoice) => {
      await queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      await queryClient.invalidateQueries({ queryKey: ['stock-units'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Draft sales invoice created.')
      navigate(`/sales/${invoice.id}`)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const updateMutation = useMutation({
    mutationFn: (payload: SalesInvoicePayload) => {
      if (invoiceId === undefined) {
        throw new Error('An invoice ID is required to update a draft.')
      }
      return updateDraftSalesInvoice(invoiceId, payload)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      await queryClient.invalidateQueries({
        queryKey: ['sales-invoice', user?.id, invoiceId],
      })
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      await queryClient.invalidateQueries({ queryKey: ['stock-units'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Draft sales invoice updated.')
      navigate(`/sales/${invoiceId}`)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  function changeCustomer(customerId: number) {
    const selectedParty = customers.find((party) => party.id === customerId)
    setValue('customer', customerId, { shouldDirty: true, shouldValidate: true })
    if (selectedParty) {
      setValue(
        'due_date',
        addDays(values.invoice_date, selectedParty.payment_terms_days ?? 0),
        { shouldDirty: true, shouldValidate: true },
      )
    }
  }

  function changeProduct(index: number, productId: number) {
    const selectedProduct = productResults.find((product) => product.id === productId)
    const line = values.items[index]
    if (!selectedProduct) {
      if (line?.product !== productId) {
        setValue(`items.${index}.product`, productId, { shouldDirty: true })
        setValue(`items.${index}.product_name`, '', { shouldDirty: true })
        setValue(`items.${index}.stock_unit_ids`, [], { shouldDirty: true })
      }
      return
    }
    setValue(`items.${index}.product`, selectedProduct.id, { shouldDirty: true, shouldValidate: true })
    setValue(`items.${index}.product_name`, selectedProduct.name, { shouldDirty: true })
    setValue(`items.${index}.stock_unit_ids`, [], { shouldDirty: true })
    if (!line?.description.trim()) {
      setValue(`items.${index}.description`, selectedProduct.name, { shouldDirty: true })
    }
    setValue(
      `items.${index}.unit_price`,
      parseDecimal(selectedProduct.default_selling_price) ?? 0,
      { shouldDirty: true, shouldValidate: true },
    )
    setValue(
      `items.${index}.tax_rate`,
      isGstRegistered === false
        ? 0
        : parseDecimal(selectedProduct.default_tax_percent) ?? 0,
      { shouldDirty: true, shouldValidate: true },
    )
  }

  function saveDraft(valuesToSave: SalesInvoiceFormValues) {
    if (!inventoryEnabled || !partiesEnabled) {
      toast.error('Enable Inventory and Parties modules to create sales invoices.')
      return
    }
    const payload = toPayload(valuesToSave)
    if (isEditing) updateMutation.mutate(payload)
    else createMutation.mutate(payload)
  }

  if (isEditing && invoiceQuery.isLoading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Loading draft…
      </div>
    )
  }

  if (isEditing && invoiceQuery.isError) {
    return (
      <div className="space-y-4">
        <InvoiceFormError message={parseApiError(invoiceQuery.error).message} />
        <button
          className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium dark:border-[#343942]"
          onClick={() => void invoiceQuery.refetch()}
          type="button"
        >
          Try again
        </button>
      </div>
    )
  }

  if (isEditing && invoiceQuery.data?.status !== 'DRAFT') {
    return (
      <div className="space-y-3">
        <InvoiceFormError message="Only draft sales invoices can be edited." />
        <Link className="text-sm font-medium underline" to={`/sales/${invoiceId}`}>
          Return to invoice
        </Link>
      </div>
    )
  }

  const savePending = createMutation.isPending || updateMutation.isPending
  const hasMissingModule = !inventoryEnabled || !partiesEnabled
  const isFormDisabled =
    savePending || isResolvingAssignments || Boolean(assignmentResolutionError)

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back to sales invoices"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            to={isEditing ? `/sales/${invoiceId}` : '/sales'}
          >
            <ArrowLeft aria-hidden="true" size={18} />
          </Link>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
              {isEditing ? 'Edit draft invoice' : 'New sales invoice'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Save as a draft, then review serialized stock units before confirmation.
            </p>
          </div>
        </div>
      </header>

      {hasMissingModule && (
        <InvoiceFormError
          message="The Inventory and Parties modules must both be enabled to create or edit a sales invoice."
        />
      )}
      {assignmentResolutionError && (
        <InvoiceFormError message={assignmentResolutionError} />
      )}
      {isResolvingAssignments && (
        <p
          className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF]"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
          Restoring this draft’s serialized stock assignments…
        </p>
      )}

      <form className="space-y-5" onSubmit={handleSubmit(saveDraft)}>
        <fieldset
          className="m-0 min-w-0 space-y-5 border-0 p-0"
          disabled={isFormDisabled}
        >
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Invoice details
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                htmlFor="invoice-customer-search"
              >
                Find customer
              </label>
              <input
                id="invoice-customer-search"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => {
                  setCustomerSearch(event.target.value)
                  setCustomerPage(1)
                }}
                placeholder="Search customer name"
                value={customerSearch}
              />
              <select
                aria-label="Customer"
                className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                disabled={!partiesEnabled || customersQuery.isLoading}
                onChange={(event) => changeCustomer(Number(event.target.value))}
                value={values.customer || ''}
              >
                <option value="">Choose a customer</option>
                {invoiceQuery.data &&
                  !customers.some((party) => party.id === invoiceQuery.data.customer) && (
                    <option value={invoiceQuery.data.customer}>
                      {invoiceQuery.data.customer_display_name}
                    </option>
                  )}
                {customers.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.name}
                  </option>
                ))}
              </select>
              {customersQuery.isError && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">
                    {parseApiError(customersQuery.error).message}
                  </p>
                  <button
                    className="text-xs font-medium underline"
                    onClick={() => void customersQuery.refetch()}
                    type="button"
                  >
                    Retry
                  </button>
                </div>
              )}
              {customersQuery.data && (
                <PaginationButtons
                  onChange={setCustomerPage}
                  page={customerPage}
                  totalPages={customersQuery.data.pagination.total_pages}
                />
              )}
              {errors.customer && (
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {errors.customer.message}
                </p>
              )}
            </div>
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                htmlFor="invoice-date"
              >
                Invoice date
              </label>
              <input
                id="invoice-date"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                type="date"
                {...register('invoice_date')}
              />
              {errors.invoice_date && (
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {errors.invoice_date.message}
                </p>
              )}
            </div>
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                htmlFor="invoice-due-date"
              >
                Due date
              </label>
              <input
                id="invoice-due-date"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                type="date"
                {...register('due_date')}
              />
              {errors.due_date && (
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  {errors.due_date.message}
                </p>
              )}
            </div>
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                htmlFor="invoice-tax-type"
              >
                Tax treatment
              </label>
              <select
                id="invoice-tax-type"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                {...register('tax_type')}
              >
                <option value="INTRA_STATE">Intra-state (CGST + SGST)</option>
                <option value="INTER_STATE">Inter-state (IGST)</option>
                <option value="NONE">No tax</option>
              </select>
              {isGstRegistered === false && (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                  No tax is selected because this company is not GST registered.
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]"
                htmlFor="invoice-notes"
              >
                Notes
              </label>
              <textarea
                id="invoice-notes"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                rows={2}
                {...register('notes')}
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
                Products and serialized stock
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                Unit prices are tax-exclusive. Choose the exact stock units to sell.
              </p>
            </div>
            <button
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() =>
                append({
                  product: 0,
                  product_name: '',
                  description: '',
                  quantity: 1,
                  unit_price: 0,
                  tax_rate: 0,
                  stock_unit_ids: [],
                })
              }
              type="button"
            >
              <Plus aria-hidden="true" size={15} />
              Add line
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-full sm:min-w-[220px] sm:flex-1">
              <label
                className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                htmlFor="product-search"
              >
                Find product
              </label>
              <input
                id="product-search"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => {
                  setProductSearch(event.target.value)
                  setProductPage(1)
                }}
                placeholder="Search product name or SKU"
                value={productSearch}
              />
            </div>
            {productsQuery.data && (
              <PaginationButtons
                onChange={setProductPage}
                page={productPage}
                totalPages={productsQuery.data.pagination.total_pages}
              />
            )}
          </div>
          {productsQuery.isError && (
            <div className="flex items-center justify-between gap-3">
              <InvoiceFormError message={parseApiError(productsQuery.error).message} />
              <button
                className="shrink-0 text-sm font-medium underline"
                onClick={() => void productsQuery.refetch()}
                type="button"
              >
                Retry
              </button>
            </div>
          )}

          {fields.map((field, index) => {
            const line = values.items[index]
            const selectedElsewhere = new Set(
              values.items.flatMap((other, otherIndex) =>
                otherIndex === index ? [] : other.stock_unit_ids,
              ),
            )
            const productField = register(`items.${index}.product`, {
              valueAsNumber: true,
            })
            const currentProductInResults = productResults.some(
              (product) => product.id === line?.product,
            )

            return (
              <article
                className="space-y-4 rounded-md border border-slate-200 p-4 dark:border-[#343942]"
                key={field.id}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
                    Line {index + 1}
                  </h3>
                  <button
                    aria-label={`Remove line ${index + 1}`}
                    className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 dark:text-[#9CA3AF] dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
                    disabled={fields.length <= 1}
                    onClick={() => remove(index)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                      htmlFor={`invoice-product-${index}`}
                    >
                      Product
                    </label>
                    <select
                      id={`invoice-product-${index}`}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      disabled={!inventoryEnabled || productsQuery.isLoading}
                      {...productField}
                      onChange={(event) => changeProduct(index, Number(event.target.value))}
                    >
                      <option value={0}>Choose a product</option>
                      {line?.product > 0 && !currentProductInResults && (
                        <option value={line.product}>
                          {line.product_name || `Product #${line.product}`}
                        </option>
                      )}
                      {productResults.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}{product.sku ? ` · ${product.sku}` : ''}
                        </option>
                      ))}
                    </select>
                    {productsQuery.isLoading && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        Loading products…
                      </p>
                    )}
                    {errors.items?.[index]?.product && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                        {errors.items[index]?.product?.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                      htmlFor={`invoice-quantity-${index}`}
                    >
                      Quantity {line?.product_name ? `(${productResults.find((product) => product.id === line.product)?.unit ?? ''})` : ''}
                    </label>
                    <input
                      id={`invoice-quantity-${index}`}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      min={1}
                      type="number"
                      {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                    />
                    {errors.items?.[index]?.quantity && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                        {errors.items[index]?.quantity?.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                      htmlFor={`invoice-unit-price-${index}`}
                    >
                      Unit price (₹)
                    </label>
                    <input
                      id={`invoice-unit-price-${index}`}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      min={0}
                      step="0.01"
                      type="number"
                      {...register(`items.${index}.unit_price`, { valueAsNumber: true })}
                    />
                    {errors.items?.[index]?.unit_price && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                        {errors.items[index]?.unit_price?.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                      htmlFor={`invoice-tax-rate-${index}`}
                    >
                      Tax rate (%)
                    </label>
                    <input
                      id={`invoice-tax-rate-${index}`}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      min={0}
                      step="0.01"
                      type="number"
                      {...register(`items.${index}.tax_rate`, { valueAsNumber: true })}
                    />
                    {errors.items?.[index]?.tax_rate && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                        {errors.items[index]?.tax_rate?.message}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label
                      className="mb-1 block text-xs font-medium text-slate-600 dark:text-[#9CA3AF]"
                      htmlFor={`invoice-description-${index}`}
                    >
                      Line description
                    </label>
                    <input
                      id={`invoice-description-${index}`}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                      {...register(`items.${index}.description`)}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-700 dark:text-[#E5E7EB]">
                      Available serialized stock units
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
                      Selected: {line?.stock_unit_ids.length ?? 0} / Qty: {line?.quantity ?? 0}
                    </p>
                  </div>
                  <StockUnitPicker
                    disabled={isFormDisabled}
                    disabledIds={selectedElsewhere}
                    inventoryEnabled={inventoryEnabled}
                    onChange={(ids) =>
                      setValue(`items.${index}.stock_unit_ids`, ids, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    productId={line?.product ?? 0}
                    quantity={line?.quantity ?? 0}
                    selectedIds={line?.stock_unit_ids ?? []}
                    userId={user?.id}
                  />
                  {errors.items?.[index]?.stock_unit_ids && (
                    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                      {errors.items[index]?.stock_unit_ids?.message}
                    </p>
                  )}
                  {line && line.stock_unit_ids.length !== line.quantity && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                      Drafts can be saved before assigning stock, but this line needs exactly {line.quantity} stock unit(s) before confirmation.
                    </p>
                  )}
                </div>
              </article>
            )
          })}
          {errors.items?.root?.message && (
            <InvoiceFormError message={errors.items.root.message} />
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Live preview
          </h2>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
              <span>Subtotal</span>
              <span className="text-right tabular-nums">{formatINR(preview.subtotal)}</span>
            </div>
            {values.tax_type === 'INTRA_STATE' ? (
              <>
                <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                  <span>CGST preview</span>
                  <span className="text-right tabular-nums">{formatINR(preview.cgst)}</span>
                </div>
                <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                  <span>SGST preview</span>
                  <span className="text-right tabular-nums">{formatINR(preview.sgst)}</span>
                </div>
              </>
            ) : values.tax_type === 'INTER_STATE' ? (
              <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                <span>IGST preview</span>
                <span className="text-right tabular-nums">{formatINR(preview.igst)}</span>
              </div>
            ) : (
              <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
                <span>Tax preview</span>
                <span className="text-right tabular-nums">{formatINR(preview.tax)}</span>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
              <span>Estimated total</span>
              <span className="text-right tabular-nums">{formatINR(preview.grandTotal)}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
              Final totals are calculated by the server after save or confirmation.
            </p>
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-2">
          <Link
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            to={isEditing ? `/sales/${invoiceId}` : '/sales'}
          >
            Cancel
          </Link>
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            disabled={
              isFormDisabled ||
              hasMissingModule ||
              productsQuery.isError ||
              customersQuery.isError
            }
            type="submit"
          >
            {savePending && (
              <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
            )}
            {isEditing ? 'Save changes' : 'Save as draft'}
          </button>
        </div>
        </fieldset>
      </form>
    </div>
  )
}

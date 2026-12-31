import { api, unwrapData, type ApiPagination, type ApiResponse } from '../../../lib/api'
import { downloadBlob } from '../../../lib/format'
import type { Shipment } from '../../shipping/shippingApi'

export type SalesInvoiceStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
export type SalesInvoicePaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID'
export type InvoiceTaxType = 'INTRA_STATE' | 'INTER_STATE' | 'NONE'

export interface SalesInvoiceItem {
  id: number
  product: number
  product_name: string
  description?: string | null
  quantity: number
  unit_price: string
  tax_rate?: string
  cgst_amount?: string
  sgst_amount?: string
  igst_amount?: string
  tax_amount?: string
  line_total?: string
  stock_unit_ids?: unknown
  serial_numbers: string[]
}

export interface SalesInvoice {
  id: number
  invoice_no: string | null
  customer: number
  customer_display_name: string
  customer_name?: string
  customer_gstin?: string
  billing_address?: string
  invoice_date: string
  due_date: string
  tax_type: InvoiceTaxType
  subtotal: string
  cgst_total: string
  sgst_total: string
  igst_total: string
  tax_total: string
  grand_total: string
  paid_amount: string
  payment_status: SalesInvoicePaymentStatus
  is_overdue: boolean
  status: SalesInvoiceStatus
  voucher: number | null
  voucher_no: string
  notes: string
  items: SalesInvoiceItem[]
  shipment: Shipment | null
  created_at: string
  updated_at: string
}

export interface SalesInvoiceItemPayload {
  product: number
  description: string
  quantity: number
  unit_price: string
  tax_rate: string
  stock_unit_ids: number[]
}

export interface SalesInvoicePayload {
  customer: number
  invoice_date: string
  due_date: string
  tax_type: InvoiceTaxType
  notes: string
  items: SalesInvoiceItemPayload[]
}

export interface SalesInvoiceWriteResponse
  extends Omit<SalesInvoicePayload, 'items'> {
  items: Array<
    SalesInvoiceItemPayload & {
      id?: number
      cgst_amount?: string
      sgst_amount?: string
      igst_amount?: string
      tax_amount?: string
      line_total?: string
      serial_numbers?: string[]
    }
  >
}

export interface SalesInvoiceConfirmation extends SalesInvoice {
  warnings?: unknown[]
}

export interface Product {
  id: number
  name: string
  sku: string | null
  category: string
  unit: string
  default_tax: number | null
  default_tax_name: string
  default_tax_percent: string
  default_selling_price?: string
  is_active?: boolean
  in_stock_count: number
  is_low_stock: boolean
}

export type PartyType = 'CUSTOMER' | 'VENDOR' | 'BOTH'

export interface Party {
  id: number
  name: string
  party_type: PartyType
  phone: string
  email: string
  gstin: string | null
  billing_address: string
  shipping_address: string
  payment_terms_days: number
  current_balance?: string
  current_balance_type?: string
  is_active?: boolean
}

export interface AvailableStockUnit {
  id: number
  product: number
  product_name: string
  product_sku: string
  warehouse: number
  warehouse_name: string
  serial_number: string
  status: 'DAMAGED' | 'IN_STOCK' | 'RETURNED' | 'SOLD'
  notes?: string
}

export interface Warehouse {
  id: number
  name: string
  location?: string
  is_default?: boolean
  is_active?: boolean
}

export interface PaginatedData<T> {
  results: T[]
  pagination: ApiPagination
}

export interface InvoiceListParams {
  page: number
  page_size: number
  search?: string
  status?: SalesInvoiceStatus
  payment_status?: SalesInvoicePaymentStatus
  customer?: number
}

export interface LookupListParams {
  page: number
  page_size: number
  search?: string
}

export interface StockUnitListParams extends LookupListParams {
  product: number
  status: 'IN_STOCK'
  warehouse?: number
  serial_number?: string
}

function unwrapPaginated<T>(response: ApiResponse<unknown>): PaginatedData<T> {
  const results = unwrapData<T[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated response.')
  }
  return { results, pagination: response.pagination }
}

export async function listSalesInvoices(
  params: InvoiceListParams,
): Promise<PaginatedData<SalesInvoice>> {
  const response = await api.get<unknown>('/api/billing/sales-invoices/', {
    params,
  })
  return unwrapPaginated<SalesInvoice>(response)
}

export async function getSalesInvoice(id: number): Promise<SalesInvoice> {
  const response = await api.get<unknown>(`/api/billing/sales-invoices/${id}/`)
  return unwrapData<SalesInvoice>(response.data)
}

export async function createSalesInvoice(
  payload: SalesInvoicePayload,
): Promise<SalesInvoice> {
  const response = await api.post<unknown>(
    '/api/billing/sales-invoices/',
    payload,
  )
  return unwrapData<SalesInvoice>(response.data)
}

export async function updateDraftSalesInvoice(
  id: number,
  payload: SalesInvoicePayload,
): Promise<SalesInvoiceWriteResponse> {
  const response = await api.patch<unknown>(
    `/api/billing/sales-invoices/${id}/`,
    payload,
  )
  return unwrapData<SalesInvoiceWriteResponse>(response.data)
}

export async function deleteDraftSalesInvoice(id: number): Promise<void> {
  await api.delete(`/api/billing/sales-invoices/${id}/`)
}

export async function confirmSalesInvoice(
  id: number,
): Promise<SalesInvoiceConfirmation> {
  const response = await api.post<unknown>(
    `/api/billing/sales-invoices/${id}/confirm/`,
  )
  return unwrapData<SalesInvoiceConfirmation>(response.data)
}

export async function cancelSalesInvoice(
  id: number,
): Promise<SalesInvoice> {
  const response = await api.post<unknown>(
    `/api/billing/sales-invoices/${id}/cancel/`,
  )
  return unwrapData<SalesInvoice>(response.data)
}

export async function downloadSalesInvoicePdf(
  invoice: SalesInvoice,
): Promise<void> {
  const response = await api.get<Blob>(
    `/api/billing/sales-invoices/${invoice.id}/pdf/`,
    { responseType: 'blob' },
  )
  const filename = invoice.invoice_no
    ? `sales-invoice-${invoice.invoice_no}.pdf`
    : `sales-invoice-${invoice.id}.pdf`
  downloadBlob(response.data, filename)
}

export async function listProducts(
  params: LookupListParams,
): Promise<PaginatedData<Product>> {
  const response = await api.get<unknown>('/api/inventory/products/', {
    params: { ...params, is_active: true },
  })
  return unwrapPaginated<Product>(response)
}

async function getWarehousePage(page: number): Promise<PaginatedData<Warehouse>> {
  const response = await api.get<unknown>('/api/inventory/warehouses/', {
    params: { is_active: true, page, page_size: 100 },
  })
  return unwrapPaginated<Warehouse>(response)
}

export async function listWarehouses(): Promise<PaginatedData<Warehouse>> {
  const firstPage = await getWarehousePage(1)
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) => getWarehousePage(index + 2),
    ),
  )
  return {
    results: [
      ...firstPage.results,
      ...remainingPages.flatMap((page) => page.results),
    ],
    pagination: firstPage.pagination,
  }
}

export async function listCustomerParties(
  params: LookupListParams,
): Promise<PaginatedData<Party>> {
  const [customers, sharedParties] = await Promise.all(
    (['CUSTOMER', 'BOTH'] as const).map(async (party_type) => {
      const response = await api.get<unknown>('/api/parties/', {
        params: { ...params, is_active: true, party_type },
      })
      return unwrapPaginated<Party>(response)
    }),
  )
  const totalPages = Math.max(
    customers.pagination.total_pages,
    sharedParties.pagination.total_pages,
  )
  return {
    results: [...customers.results, ...sharedParties.results],
    pagination: {
      count: customers.pagination.count + sharedParties.pagination.count,
      page: params.page,
      page_size: params.page_size * 2,
      total_pages: totalPages,
      next: params.page < totalPages ? String(params.page + 1) : null,
      previous: params.page > 1 ? String(params.page - 1) : null,
    },
  }
}

export async function listAvailableStockUnits(
  params: StockUnitListParams,
): Promise<PaginatedData<AvailableStockUnit>> {
  const response = await api.get<unknown>('/api/inventory/stock-units/', {
    params,
  })
  return unwrapPaginated<AvailableStockUnit>(response)
}

export async function findAvailableStockUnitBySerial(
  product: number,
  serial_number: string,
): Promise<AvailableStockUnit | undefined> {
  const response = await listAvailableStockUnits({
    page: 1,
    page_size: 20,
    product,
    serial_number,
    status: 'IN_STOCK',
  })
  return response.results.find((unit) => unit.serial_number === serial_number)
}

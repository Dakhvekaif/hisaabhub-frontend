import {
  api,
  unwrapData,
  type ApiPagination,
  type ApiResponse,
} from '../../../lib/api'

export type PurchaseBillStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
export type PurchaseBillPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID'
export type PurchaseTaxType = 'INTRA_STATE' | 'INTER_STATE' | 'NONE'

export interface PurchaseBillItem {
  id: number
  product: number
  product_name: string
  warehouse: number | null
  warehouse_name: string
  description: string
  quantity: number
  unit_price: string
  tax_rate: string
  cgst_amount: string
  sgst_amount: string
  igst_amount: string
  tax_amount: string
  line_total: string
  serial_numbers: string[]
}

export interface PurchaseBill {
  id: number
  vendor: number
  vendor_name: string
  vendor_bill_no: string
  bill_date: string
  due_date: string
  tax_type: PurchaseTaxType
  subtotal: string
  cgst_total: string
  sgst_total: string
  igst_total: string
  tax_total: string
  grand_total: string
  paid_amount: string
  payment_status: PurchaseBillPaymentStatus
  status: PurchaseBillStatus
  voucher: number | null
  voucher_no: string
  notes: string
  created_at: string
  updated_at: string
  items: PurchaseBillItem[]
}

export interface PurchaseBillItemPayload {
  product: number
  warehouse: number | null
  description: string
  quantity: number
  unit_price: string
  tax_rate: string
  serial_numbers: string[]
}

export interface PurchaseBillPayload {
  vendor: number
  vendor_bill_no: string
  bill_date: string
  due_date: string
  tax_type: PurchaseTaxType
  notes: string
  items: PurchaseBillItemPayload[]
}

export interface PurchaseBillListParams {
  page: number
  page_size: number
  status?: PurchaseBillStatus
  payment_status?: PurchaseBillPaymentStatus
  vendor?: number
  search?: string
}

export interface PaginatedPurchaseBills {
  results: PurchaseBill[]
  pagination: ApiPagination
}

function unwrapPaginated<T>(
  response: ApiResponse<unknown>,
  errorMessage: string,
): { results: T[]; pagination: ApiPagination } {
  const results = unwrapData<T[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error(errorMessage)
  }
  return { results, pagination: response.pagination }
}

export async function listPurchaseBills(
  params: PurchaseBillListParams,
): Promise<PaginatedPurchaseBills> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/billing/purchase-bills/',
    { params },
  )
  return unwrapPaginated<PurchaseBill>(
    response,
    'The API returned an invalid paginated purchase bills response.',
  )
}

export async function getPurchaseBill(id: number): Promise<PurchaseBill> {
  const response = await api.get<unknown>(`/api/billing/purchase-bills/${id}/`)
  return unwrapData<PurchaseBill>(response.data)
}

export async function createPurchaseBill(
  payload: PurchaseBillPayload,
): Promise<PurchaseBill> {
  const response = await api.post<unknown>(
    '/api/billing/purchase-bills/',
    payload,
  )
  return unwrapData<PurchaseBill>(response.data)
}

export async function updateDraftPurchaseBill(
  id: number,
  payload: PurchaseBillPayload,
): Promise<PurchaseBill> {
  const response = await api.patch<unknown>(
    `/api/billing/purchase-bills/${id}/`,
    payload,
  )
  return unwrapData<PurchaseBill>(response.data)
}

export async function deleteDraftPurchaseBill(id: number): Promise<void> {
  await api.delete(`/api/billing/purchase-bills/${id}/`)
}

export async function confirmPurchaseBill(id: number): Promise<PurchaseBill> {
  const response = await api.post<unknown>(
    `/api/billing/purchase-bills/${id}/confirm/`,
    {},
  )
  return unwrapData<PurchaseBill>(response.data)
}

export async function cancelPurchaseBill(id: number): Promise<PurchaseBill> {
  const response = await api.post<unknown>(
    `/api/billing/purchase-bills/${id}/cancel/`,
  )
  return unwrapData<PurchaseBill>(response.data)
}

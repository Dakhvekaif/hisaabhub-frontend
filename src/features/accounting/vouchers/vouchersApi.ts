import {
  api,
  unwrapData,
  type ApiPagination,
  type ApiResponse,
} from '../../../lib/api'

export const voucherTypes = [
  'PURCHASE',
  'SALES',
  'RECEIPT',
  'PAYMENT',
  'EXPENSE',
  'CONTRA',
  'JOURNAL',
] as const

export type VoucherType = (typeof voucherTypes)[number]

export interface VoucherEntry {
  id: number
  ledger: number
  ledger_name: string
  ledger_code: string
  debit?: string
  credit?: string
}

export interface Voucher {
  id: number
  voucher_no: string | null
  voucher_type: VoucherType
  date: string
  narration: string
  reference_type: string | null
  reference_id: number | null
  is_reversed: boolean
  reversed_voucher: number | null
  entries: VoucherEntry[]
  created_at: string
}

export interface VoucherListParams {
  page: number
  page_size: number
  voucher_type?: VoucherType
  date?: string
  is_reversed?: boolean
  reference_type?: string
  search?: string
}

export interface VoucherListData {
  results: Voucher[]
  pagination: ApiPagination
}

export async function listVouchers(
  params: VoucherListParams,
): Promise<VoucherListData> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/accounting/vouchers/',
    { params },
  )
  const results = unwrapData<Voucher[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated vouchers response.')
  }
  return { results, pagination: response.pagination }
}

export async function getVoucher(id: number): Promise<Voucher> {
  const response = await api.get<unknown>(`/api/accounting/vouchers/${id}/`)
  return unwrapData<Voucher>(response.data)
}

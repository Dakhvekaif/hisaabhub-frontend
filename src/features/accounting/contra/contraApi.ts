import {
  api,
  unwrapData,
  type ApiPagination,
  type ApiResponse,
} from '../../../lib/api'

export interface ContraVoucherEntry {
  id: number
  ledger: number
  ledger_name: string
  ledger_code: string
  debit?: string
  credit?: string
}

export interface ContraVoucher {
  id: number
  voucher_no: string | null
  voucher_type: 'CONTRA'
  date: string
  narration: string
  reference_type: string | null
  reference_id: number | null
  is_reversed: boolean
  reversed_voucher: number | null
  entries: ContraVoucherEntry[]
  created_at: string
}

export interface ContraPayload {
  source_ledger: number
  destination_ledger: number
  amount: string
  transfer_date: string
  narration: string
}

export interface ContraListParams {
  page: number
  page_size: number
  search?: string
  date?: string
  is_reversed?: boolean
}

export interface ContraListData {
  results: ContraVoucher[]
  pagination: ApiPagination
}

export async function listContraVouchers(
  params: ContraListParams,
): Promise<ContraListData> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/accounting/vouchers/',
    { params: { ...params, voucher_type: 'CONTRA' } },
  )
  const results = unwrapData<ContraVoucher[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated voucher response.')
  }
  return { results, pagination: response.pagination }
}

export async function createContraTransfer(
  payload: ContraPayload,
): Promise<ContraVoucher> {
  const response = await api.post<unknown>(
    '/api/accounting/contra/',
    payload,
  )
  return unwrapData<ContraVoucher>(response.data)
}

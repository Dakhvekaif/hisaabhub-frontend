import { api, unwrapData, type ApiPagination, type ApiResponse } from '../../lib/api'

export type PartyType = 'CUSTOMER' | 'VENDOR' | 'BOTH'
export type OpeningBalanceType = 'DR' | 'CR'

export interface Party {
  id: number
  name: string
  party_type: PartyType
  phone: string
  email: string
  gstin: string | null
  billing_address: string
  shipping_address: string
  credit_limit: string | null
  payment_terms_days: number
  opening_balance: string
  opening_balance_type: OpeningBalanceType
  ledger: number
  ledger_name: string
  ledger_group: 'Sundry Debtors' | 'Sundry Creditors'
  current_balance?: string
  current_balance_type?: OpeningBalanceType
  is_active?: boolean
}

export interface PartyPayload {
  name: string
  party_type: PartyType
  phone: string
  email: string
  gstin: string
  billing_address: string
  shipping_address: string
  credit_limit?: string | null
  payment_terms_days: number
  opening_balance: string
  opening_balance_type: OpeningBalanceType
}

export interface PartyListParams {
  page: number
  page_size: number
  party_type?: PartyType
  search?: string
  is_active?: boolean
}

export interface PaginatedParties {
  results: Party[]
  pagination: ApiPagination
}

export async function listParties(
  params: PartyListParams,
): Promise<PaginatedParties> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/parties/',
    { params },
  )
  const results = unwrapData<Party[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated parties response.')
  }
  return { results, pagination: response.pagination }
}

export async function createParty(payload: PartyPayload): Promise<Party> {
  const response = await api.post<unknown>('/api/parties/', payload)
  return unwrapData<Party>(response.data)
}

export async function updateParty(
  id: number,
  payload: PartyPayload,
): Promise<Party> {
  const response = await api.patch<unknown>(`/api/parties/${id}/`, payload)
  return unwrapData<Party>(response.data)
}

export async function deleteParty(id: number): Promise<void> {
  await api.delete(`/api/parties/${id}/`)
}

import { api, unwrapData, type ApiResponse } from '../../lib/api'
import type { ApiPagination } from '../../lib/api'

export type AccountingCategory =
  | 'ASSET'
  | 'LIABILITY'
  | 'EQUITY'
  | 'INCOME'
  | 'EXPENSE'

export type BalanceType = 'DR' | 'CR'

export interface AccountingAccountGroup {
  id: number
  name: string
  category: AccountingCategory
  parent: number | null
  is_cash_or_bank_group: boolean
}

export interface AccountingDropdownLedger {
  id: number
  name: string
  code: string | null
  group_id: number
  group_name: string
  category: AccountingCategory
  is_cash_or_bank: boolean
  is_system: boolean
}

export interface AccountingDropdownsData {
  account_groups: AccountingAccountGroup[]
  ledgers: AccountingDropdownLedger[]
  bank_and_cash_ledgers: AccountingDropdownLedger[]
  expense_ledgers: AccountingDropdownLedger[]
}

export interface AccountingLedger {
  id: number
  name: string
  group: number
  group_name: string
  nature: AccountingCategory
  code: string | null
  opening_balance: string
  opening_balance_type: BalanceType
  current_balance: string
  current_balance_type: BalanceType
  is_cash_or_bank: boolean
  is_system: boolean
}

export interface AccountingLedgerPayload {
  name: string
  group: number
  opening_balance: string
  opening_balance_type: BalanceType
}

export interface AccountingLedgerListParams {
  page: number
  page_size: number
  search?: string
  group?: number
  nature?: AccountingCategory
}

export interface AccountingLedgerListData {
  results: AccountingLedger[]
  pagination?: ApiPagination
}

export interface LedgerStatementTransaction {
  entry_id: number
  voucher_id: number
  date: string
  voucher_no: string
  voucher_type: string
  narration: string
  is_reversed: boolean
  debit: string
  credit: string
  running_balance: string
  running_balance_type: BalanceType
}

export interface LedgerStatementData {
  ledger: {
    id: number
    name: string
    code: string | null
    group: string
    nature: AccountingCategory
  }
  from_date: string | null
  to_date: string | null
  opening_balance: string
  opening_balance_type: BalanceType
  period_debit_total: string
  period_credit_total: string
  closing_balance: string
  closing_balance_type: BalanceType
  entries: LedgerStatementTransaction[]
}

export async function getAccountingDropdowns(): Promise<AccountingDropdownsData> {
  const response = await api.get<unknown>('/api/accounting/dropdowns/')
  return unwrapData<AccountingDropdownsData>(response.data)
}

export async function listLedgers(
  params: AccountingLedgerListParams,
): Promise<AccountingLedgerListData> {
  const response = await api.get<unknown>('/api/accounting/ledgers/', {
    params,
  })
  const apiResponse = response as ApiResponse<unknown>
  return {
    results: unwrapData<AccountingLedger[]>(response.data),
    pagination: apiResponse.pagination,
  }
}

export async function createLedger(
  payload: AccountingLedgerPayload,
): Promise<AccountingLedger> {
  const response = await api.post<unknown>('/api/accounting/ledgers/', payload)
  return unwrapData<AccountingLedger>(response.data)
}

export async function updateLedger(
  id: number,
  payload: AccountingLedgerPayload,
): Promise<AccountingLedger> {
  const response = await api.patch<unknown>(
    `/api/accounting/ledgers/${id}/`,
    payload,
  )
  return unwrapData<AccountingLedger>(response.data)
}

export async function deleteLedger(id: number): Promise<void> {
  const response = await api.delete<unknown>(`/api/accounting/ledgers/${id}/`)
  unwrapData<unknown>(response.data)
}

export async function getLedgerStatement(
  id: number,
  from: string,
  to: string,
): Promise<LedgerStatementData> {
  const response = await api.get<unknown>(
    `/api/accounting/ledgers/${id}/statement/`,
    { params: { from, to } },
  )
  return unwrapData<LedgerStatementData>(response.data)
}

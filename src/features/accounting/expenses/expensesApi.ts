import { api, unwrapData, type ApiPagination, type ApiResponse } from '../../../lib/api'

export type ExpenseStatus = 'CONFIRMED' | 'CANCELLED'
export type ExpensePaymentStatus = 'PAID' | 'UNPAID'

export interface Expense {
  id: number
  expense_ledger: number
  expense_ledger_name: string
  payment_ledger: number
  payment_ledger_name: string
  amount: string
  expense_date: string
  vendor_name?: string
  bill_reference?: string
  payment_status?: ExpensePaymentStatus
  status?: ExpenseStatus
  voucher?: number | null
  voucher_no: string
  notes?: string
  created_at: string
  updated_at: string
}

export interface ExpensePayload {
  expense_ledger: number
  payment_ledger: number
  amount: string
  expense_date: string
  vendor_name: string
  bill_reference: string
  notes: string
}

export interface ExpenseListParams {
  page: number
  page_size: number
  expense_ledger?: number
  expense_date?: string
  status?: ExpenseStatus
  payment_status?: ExpensePaymentStatus
  search?: string
}

export interface ExpenseListData {
  results: Expense[]
  pagination: ApiPagination
}

export async function listExpenses(
  params: ExpenseListParams,
): Promise<ExpenseListData> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/accounting/expenses/',
    { params },
  )
  const results = unwrapData<Expense[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated expenses response.')
  }
  return { results, pagination: response.pagination }
}

export async function createExpense(payload: ExpensePayload): Promise<Expense> {
  const response = await api.post<unknown>(
    '/api/accounting/expenses/',
    payload,
  )
  return unwrapData<Expense>(response.data)
}

export async function cancelExpense(id: number): Promise<Expense> {
  const response = await api.post<unknown>(
    `/api/accounting/expenses/${id}/cancel/`,
  )
  return unwrapData<Expense>(response.data)
}

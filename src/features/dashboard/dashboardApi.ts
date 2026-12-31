import { api, unwrapData } from '../../lib/api'

export type DashboardNumericValue = number | string

export interface DashboardData {
  as_of: string
  total_in_stock_units: number
  in_stock_units_count?: number
  low_stock_count: number
  pending_shipments_count: number
  today_confirmed_invoices_count: number
  draft_invoices_count: number
  month_start?: string
  inventory_valuation?: string
  today_sales?: string
  month_sales?: string
  month_purchases?: string
  month_expenses?: string
  cash_balance?: string
  bank_balance?: string
  cash_and_bank_total?: string
  total_receivables?: string
  total_payables?: string
  overdue_invoices_count?: number
}

export interface DashboardSalesInvoice {
  id: number | string
  invoice_no: string | null
  customer_name?: string | null
  customer?: string | { name?: string } | null
  invoice_date?: string | null
  date?: string | null
  status?: string | null
}

export interface IncomeExpensePoint {
  month: string
  income?: DashboardNumericValue
  expense?: DashboardNumericValue
  expenses?: DashboardNumericValue
  total_income?: DashboardNumericValue
  total_expense?: DashboardNumericValue
}

export type DashboardListResponse<T> = T[] | { results: T[] }
export type IncomeExpenseResponse =
  | IncomeExpensePoint[]
  | { results: IncomeExpensePoint[] }

function unwrapResponse<T>(response: { data: unknown }): T {
  return unwrapData<T>(response.data)
}

export async function getDashboardData(): Promise<DashboardData> {
  const response = await api.get<unknown>('/api/reports/dashboard/')
  return unwrapResponse<DashboardData>(response)
}

export async function getIncomeExpenseReport(): Promise<IncomeExpenseResponse> {
  const response = await api.get<unknown>('/api/reports/income-vs-expense/')
  return unwrapResponse<IncomeExpenseResponse>(response)
}

export async function getRecentSalesInvoices(): Promise<
  DashboardListResponse<DashboardSalesInvoice>
> {
  const response = await api.get<unknown>('/api/billing/sales-invoices/')
  return unwrapResponse<DashboardListResponse<DashboardSalesInvoice>>(response)
}

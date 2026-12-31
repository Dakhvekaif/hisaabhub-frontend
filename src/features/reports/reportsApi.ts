import { api, unwrapData } from '../../lib/api'
import { downloadBlob } from '../../lib/format'

export interface LedgerBreakdownItem {
  ledger: string
  group: string
  amount: string
}

export interface BalanceSheetReportData {
  as_of: string
  assets: {
    cash_and_bank: string
    accounts_receivable: string
    other_assets: string
    inventory_valuation: string
    inventory_units_count: number
    total_assets: string
    ledger_breakdown: LedgerBreakdownItem[]
  }
  liabilities: {
    accounts_payable: string
    net_gst_payable: string
    unpaid_expenses: string
    other_liabilities: string
    total_liabilities: string
    ledger_breakdown: LedgerBreakdownItem[]
  }
  equity: {
    capital: string
    retained_earnings: string
    total_equity: string
    ledger_breakdown: LedgerBreakdownItem[]
  }
  total_assets: string
  total_liabilities_and_equity: string
  difference: string
  is_balanced: boolean
}

export interface OperatingExpenseItem {
  ledger_id: number
  ledger_name: string
  group_name: string
  amount: string
}

export interface MonthlyPLItem {
  month: string
  revenue: string
  purchases: string
  operating_expenses: string
  net_cash_flow_pl: string
}

export interface IncomeVsExpenseReportData {
  from_date: string
  to_date: string
  revenue: string
  opening_inventory: string
  purchases: string
  closing_inventory: string
  cogs: string
  gross_profit: string
  operating_expenses_total: string
  operating_expenses: OperatingExpenseItem[]
  net_profit: string
  monthly_breakdown: MonthlyPLItem[]
}

export async function getBalanceSheetReport(
  asOf: string,
): Promise<BalanceSheetReportData> {
  const response = await api.get<unknown>('/api/reports/balance-sheet/', {
    params: { as_of: asOf },
  })
  return unwrapData<BalanceSheetReportData>(response.data)
}

export async function exportBalanceSheetReport(asOf: string): Promise<void> {
  const response = await api.get<Blob>('/api/reports/balance-sheet/', {
    params: { as_of: asOf, export: 'xlsx' },
    responseType: 'blob',
  })
  downloadBlob(response.data, `balance-sheet-${asOf}.xlsx`)
}

export async function getIncomeVsExpenseReport(
  from: string,
  to: string,
): Promise<IncomeVsExpenseReportData> {
  const response = await api.get<unknown>('/api/reports/income-vs-expense/', {
    params: { from, to },
  })
  return unwrapData<IncomeVsExpenseReportData>(response.data)
}

export async function exportIncomeVsExpenseReport(
  from: string,
  to: string,
): Promise<void> {
  const response = await api.get<Blob>('/api/reports/income-vs-expense/', {
    params: { from, to, export: 'xlsx' },
    responseType: 'blob',
  })
  downloadBlob(response.data, `income-vs-expense-${from}-to-${to}.xlsx`)
}

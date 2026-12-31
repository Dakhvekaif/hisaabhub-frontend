import { api, unwrapData } from '../../lib/api'
import { downloadBlob } from '../../lib/format'

export interface LowStockWarehouseBreakdown {
  warehouse_id: number
  warehouse_name: string
  in_stock_count: number
}

export interface LowStockItem {
  product_id: number
  name: string
  sku: string
  category: string
  unit: string
  min_stock_threshold: number
  in_stock_count: number
  shortage_qty: number
  warehouses: LowStockWarehouseBreakdown[]
}

export interface LowStockReportData {
  count: number
  items: LowStockItem[]
}

export async function getLowStockReport(): Promise<LowStockReportData> {
  const response = await api.get<unknown>('/api/reports/low-stock/')
  return unwrapData<LowStockReportData>(response.data)
}

export async function exportLowStockReport(): Promise<void> {
  const response = await api.get<Blob>('/api/reports/low-stock/', {
    params: { export: 'xlsx' },
    responseType: 'blob',
  })
  downloadBlob(response.data, 'low-stock-report.xlsx')
}

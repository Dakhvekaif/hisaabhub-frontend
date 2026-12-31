import {
  api,
  unwrapData,
  type ApiPagination,
  type ApiResponse,
} from '../../../lib/api'
import {
  listProducts,
  type Product,
} from '../products/productsApi'
import { listWarehouses, type Warehouse } from '../../billing/sales/salesApi'

export const stockUnitStatuses = [
  'IN_STOCK',
  'SOLD',
  'RETURNED',
  'DAMAGED',
] as const

export type StockUnitStatus = (typeof stockUnitStatuses)[number]

export interface StockUnit {
  id: number
  product: number
  product_name: string
  product_sku: string
  warehouse: number
  warehouse_name: string
  serial_number: string
  status: StockUnitStatus
  cost_price?: string
  notes?: string
  created_at: string
  updated_at: string
}

export interface StockUnitListParams {
  page: number
  page_size: number
  status?: StockUnitStatus
  product?: number
  warehouse?: number
  search?: string
}

export interface PaginatedStockUnits {
  results: StockUnit[]
  pagination: ApiPagination
}

export interface OpeningStockPayload {
  product: number
  warehouse?: number
  cost_price: string
  serial_numbers: string[]
}

function getStockUnitResults(
  response: ApiResponse<unknown>,
): PaginatedStockUnits {
  const results = unwrapData<StockUnit[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated stock units response.')
  }
  return { results, pagination: response.pagination }
}

export async function listStockUnits(
  params: StockUnitListParams,
): Promise<PaginatedStockUnits> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/inventory/stock-units/',
    { params },
  )
  return getStockUnitResults(response)
}

export async function getStockUnit(id: number): Promise<StockUnit> {
  const response = await api.get<unknown>(`/api/inventory/stock-units/${id}/`)
  return unwrapData<StockUnit>(response.data)
}

export async function createOpeningStock(
  payload: OpeningStockPayload,
): Promise<StockUnit[]> {
  const response = await api.post<unknown>(
    '/api/inventory/stock-units/opening-stock/',
    payload,
  )
  return unwrapData<StockUnit[]>(response.data)
}

export async function markStockUnitDamaged(
  id: number,
  notes: string,
): Promise<StockUnit> {
  const response = await api.patch<unknown>(
    `/api/inventory/stock-units/${id}/mark-damaged/`,
    { notes },
  )
  return unwrapData<StockUnit>(response.data)
}

export async function listStockUnitProducts(): Promise<Product[]> {
  const firstPage = await listProducts({ page: 1, page_size: 100 })
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) => listProducts({ page: index + 2, page_size: 100 }),
    ),
  )
  return [
    ...firstPage.results,
    ...remainingPages.flatMap((page) => page.results),
  ].filter((product) => product.is_active)
}

export async function listStockUnitWarehouses(): Promise<Warehouse[]> {
  const response = await listWarehouses()
  return response.results
}

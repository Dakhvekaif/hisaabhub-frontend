import {
  api,
  unwrapData,
  type ApiPagination,
  type ApiResponse,
} from '../../../lib/api'

export interface Product {
  id: number
  name: string
  sku: string | null
  hsn_code: string | null
  category: string
  unit: string
  default_tax: number | null
  default_tax_name: string | null
  default_tax_percent: string | null
  min_stock_threshold: number
  default_purchase_price?: string
  default_selling_price: string
  is_active: boolean
  in_stock_count: number
  is_low_stock: boolean
  created_at: string
}

export interface TaxRate {
  id: number
  name: string
  rate_percent: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ProductPayload {
  name: string
  sku: string
  hsn_code: string | null
  category: string
  unit: string
  default_tax: number | null
  min_stock_threshold: number
  default_purchase_price?: string
  default_selling_price: string
  is_active?: boolean
}

export interface ProductListParams {
  page: number
  page_size: number
  search?: string
  low_stock?: boolean
}

export interface PaginatedProducts {
  results: Product[]
  pagination: ApiPagination
}

function getResults<T>(
  response: ApiResponse<unknown>,
  errorMessage: string,
): { results: T[]; pagination: ApiPagination } {
  const results = unwrapData<T[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error(errorMessage)
  }
  return { results, pagination: response.pagination }
}

export async function listProducts(
  params: ProductListParams,
): Promise<PaginatedProducts> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/inventory/products/',
    { params },
  )
  return getResults<Product>(
    response,
    'The API returned an invalid paginated products response.',
  )
}

async function getTaxRatePage(
  page: number,
): Promise<{ results: TaxRate[]; pagination: ApiPagination }> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/inventory/tax-rates/',
    { params: { is_active: true, page, page_size: 100 } },
  )
  return getResults<TaxRate>(
    response,
    'The API returned an invalid paginated tax rates response.',
  )
}

export async function listTaxRates(): Promise<TaxRate[]> {
  const firstPage = await getTaxRatePage(1)
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) => getTaxRatePage(index + 2),
    ),
  )
  return [
    ...firstPage.results,
    ...remainingPages.flatMap((page) => page.results),
  ]
}

export async function createProduct(
  payload: ProductPayload,
): Promise<Product> {
  const response = await api.post<unknown>(
    '/api/inventory/products/',
    payload,
  )
  return unwrapData<Product>(response.data)
}

export async function updateProduct(
  id: number,
  payload: ProductPayload,
): Promise<Product> {
  const response = await api.patch<unknown>(
    `/api/inventory/products/${id}/`,
    payload,
  )
  return unwrapData<Product>(response.data)
}

export async function deleteProduct(id: number): Promise<void> {
  await api.delete(`/api/inventory/products/${id}/`)
}

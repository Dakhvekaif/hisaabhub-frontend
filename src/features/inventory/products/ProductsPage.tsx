import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Download,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { exportLowStockReport } from '../../reports/lowStockApi'
import { ProductFormDrawer } from './ProductFormDrawer'
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  type Product,
  type ProductPayload,
} from './productsApi'

const pageSize = 20

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function StockStatus({ product }: { product: Product }) {
  const status =
    product.in_stock_count === 0
      ? 'Out of Stock'
      : product.is_low_stock
        ? 'Low Stock'
        : 'In Stock'
  const statusClass =
    product.in_stock_count === 0
      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
      : product.is_low_stock
        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass}`}>
      {status}
    </span>
  )
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-[#343942]">
      <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
        Page {page.toLocaleString('en-IN')} of{' '}
        {Math.max(totalPages, 1).toLocaleString('en-IN')}
      </p>
      <div className="flex gap-2">
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          type="button"
        >
          Previous
        </button>
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          type="button"
        >
          Next
        </button>
      </div>
    </div>
  )
}

export function ProductsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [productToEdit, setProductToEdit] = useState<Product | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)
  const canAccessInventory = hasModuleAccess(user, 'INVENTORY')
  const isAdmin = isCompanyAdmin(user)
  const lowStockOnly = searchParams.get('low_stock') === 'true'

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [search])

  const productsQuery = useQuery({
    queryKey: [
      'products',
      user?.id,
      debouncedSearch,
      lowStockOnly,
      page,
      pageSize,
    ],
    queryFn: () =>
      listProducts({
        page,
        page_size: pageSize,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(lowStockOnly ? { low_stock: true } : {}),
      }),
    enabled: canAccessInventory,
  })

  const refreshProductData = async () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['low-stock'] }),
      queryClient.invalidateQueries({ queryKey: ['low-stock-report'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-units'] }),
    ])

  const saveMutation = useMutation({
    mutationFn: ({
      product,
      payload,
    }: {
      product: Product | null
      payload: ProductPayload
    }) =>
      product
        ? updateProduct(product.id, payload)
        : createProduct(payload),
    onSuccess: async (_savedProduct, { product }) => {
      await refreshProductData()
      toast.success(product ? 'Product updated.' : 'Product added.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteProduct,
    onSuccess: async () => {
      await refreshProductData()
      toast.success('Product deleted.')
      setProductToDelete(null)
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  const exportMutation = useMutation({
    mutationFn: exportLowStockReport,
    onSuccess: () => toast.success('Low-stock report downloaded.'),
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!canAccessInventory) return null

  const products = productsQuery.data?.results ?? []
  const pagination = productsQuery.data?.pagination

  async function submitProduct(payload: ProductPayload) {
    await saveMutation.mutateAsync({ product: productToEdit, payload })
    setIsDrawerOpen(false)
    setProductToEdit(null)
  }

  function openCreateDrawer() {
    setProductToEdit(null)
    saveMutation.reset()
    setIsDrawerOpen(true)
  }

  function openEditDrawer(product: Product) {
    setProductToEdit(product)
    saveMutation.reset()
    setIsDrawerOpen(true)
  }

  function toggleLowStock() {
    const nextParams = new URLSearchParams(searchParams)
    if (lowStockOnly) {
      nextParams.delete('low_stock')
    } else {
      nextParams.set('low_stock', 'true')
    }
    setSearchParams(nextParams)
    setPage(1)
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Manage product details, pricing, tax, and stock thresholds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
              type="button"
            >
              {exportMutation.isPending ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
              ) : (
                <Download aria-hidden="true" size={16} />
              )}
              Export Low Stock
            </button>
          )}
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            onClick={openCreateDrawer}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Add Product
          </button>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="relative w-full sm:min-w-[220px] sm:flex-1">
            <span className="sr-only">Search products</span>
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]"
              size={16}
            />
            <input
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name, SKU, HSN, or category"
              value={search}
            />
          </label>
          <button
            aria-pressed={lowStockOnly}
            className={
              lowStockOnly
                ? 'rounded-md bg-amber-100 px-3 py-2 text-sm font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
            }
            onClick={toggleLowStock}
            type="button"
          >
            Low Stock Only
          </button>
        </div>

        {productsQuery.isLoading ? (
          <div aria-busy="true" className="space-y-3 p-5" role="status">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                className="h-12 animate-pulse rounded-md bg-slate-100 dark:bg-[#2A2E35]"
                key={index}
              />
            ))}
            <span className="sr-only">Loading products…</span>
          </div>
        ) : productsQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(productsQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void productsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              {lowStockOnly ? 'No low-stock products found' : 'No products found'}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              {lowStockOnly
                ? 'Your stock levels are currently above their minimum thresholds.'
                : 'Adjust your search or add your first product.'}
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Tax</th>
                  {isAdmin && (
                    <th className="px-4 py-3 text-right">Purchase price</th>
                  )}
                  <th className="px-4 py-3 text-right">Selling price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {products.map((product) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={product.id}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-[#E5E7EB]">
                        {product.name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {product.sku || 'No SKU'}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {product.category || 'Uncategorized'}
                        {product.hsn_code ? ` · HSN ${product.hsn_code}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <p className="tabular-nums">
                        {product.in_stock_count.toLocaleString('en-IN')} {product.unit}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
                        Min: {product.min_stock_threshold.toLocaleString('en-IN')}
                      </p>
                      <div className="mt-1">
                        <StockStatus product={product} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {product.default_tax_name || 'No Tax'}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatAmount(product.default_purchase_price)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(product.default_selling_price)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          aria-label={`Edit ${product.name}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                          onClick={() => openEditDrawer(product)}
                          type="button"
                        >
                          <Pencil aria-hidden="true" size={14} />
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            aria-label={`Delete ${product.name}`}
                            className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                            onClick={() => {
                              deleteMutation.reset()
                              setProductToDelete(product)
                            }}
                            type="button"
                          >
                            <Trash2 aria-hidden="true" size={14} />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!productsQuery.isLoading && !productsQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {isDrawerOpen && (
        <ProductFormDrawer
          isSaving={saveMutation.isPending}
          onClose={() => {
            if (!saveMutation.isPending) {
              setIsDrawerOpen(false)
              setProductToEdit(null)
            }
          }}
          onSubmit={submitProduct}
          product={productToEdit}
        />
      )}

      {isAdmin && productToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="product-delete-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="alertdialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="product-delete-title"
            >
              Delete {productToDelete.name}?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              This product will be removed from your catalog.
            </p>
            {deleteMutation.isError && (
              <p className="mt-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
                {parseApiError(deleteMutation.error).message}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={deleteMutation.isPending}
                onClick={() => setProductToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-700 dark:hover:bg-rose-600"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(productToDelete.id)}
                type="button"
              >
                {deleteMutation.isPending ? 'Deleting…' : 'Delete product'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

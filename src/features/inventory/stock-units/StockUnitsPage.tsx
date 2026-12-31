import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { listStockUnitProducts, listStockUnitWarehouses, listStockUnits, stockUnitStatuses, type StockUnit, type StockUnitStatus } from './stockUnitsApi'
import { OpeningStockDrawer } from './OpeningStockDrawer'
import { MarkDamagedModal } from './MarkDamagedModal'
import { StockUnitDetailDrawer } from './StockUnitDetailDrawer'

const pageSize = 20

const statusClass: Record<StockUnitStatus, string> = {
  IN_STOCK: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  SOLD: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  RETURNED: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  DAMAGED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
}

const statusLabel: Record<StockUnitStatus, string> = {
  IN_STOCK: 'In Stock',
  SOLD: 'Sold',
  RETURNED: 'Returned',
  DAMAGED: 'Damaged',
}

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

export function StockUnitsPage() {
  const { user } = useAuth()
  const canAccessInventory = hasModuleAccess(user, 'INVENTORY')
  const isAdmin = isCompanyAdmin(user)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState<StockUnitStatus | ''>('')
  const [product, setProduct] = useState('')
  const [warehouse, setWarehouse] = useState('')
  const [page, setPage] = useState(1)
  const [isOpeningDrawerOpen, setIsOpeningDrawerOpen] = useState(false)
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null)
  const [unitToDamage, setUnitToDamage] = useState<StockUnit | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const productsQuery = useQuery({
    queryKey: ['products', user?.id, 'stock-unit-options'],
    queryFn: listStockUnitProducts,
    enabled: canAccessInventory,
    staleTime: 5 * 60 * 1000,
  })
  const warehousesQuery = useQuery({
    queryKey: ['warehouses', user?.id],
    queryFn: listStockUnitWarehouses,
    enabled: canAccessInventory,
    staleTime: 5 * 60 * 1000,
  })
  const warehouses = warehousesQuery.data ?? []
  const stockUnitsQuery = useQuery({
    queryKey: [
      'stock-units',
      user?.id,
      status,
      product,
      warehouses.length > 1 ? warehouse : '',
      debouncedSearch,
      page,
      pageSize,
    ],
    queryFn: () =>
      listStockUnits({
        page,
        page_size: pageSize,
        ...(status ? { status } : {}),
        ...(product ? { product: Number(product) } : {}),
        ...(warehouses.length > 1 && warehouse
          ? { warehouse: Number(warehouse) }
          : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      }),
    enabled: canAccessInventory,
  })

  const stockUnits = stockUnitsQuery.data?.results ?? []
  const pagination = stockUnitsQuery.data?.pagination

  if (!canAccessInventory) return null

  function resetPageAnd<T>(setter: (value: T) => void, value: T) {
    setter(value)
    setPage(1)
  }

  function openDamagedModal(unit: StockUnit) {
    if (!isAdmin || unit.status !== 'IN_STOCK') {
      toast.error('Only a company administrator can mark an in-stock unit as damaged.')
      return
    }
    setUnitToDamage(unit)
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">Stock Units</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Track serialized stock across your warehouses.
          </p>
        </div>
        {isAdmin && (
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            onClick={() => setIsOpeningDrawerOpen(true)}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Add Opening Stock
          </button>
        )}
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-4 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div className="flex flex-wrap gap-2" aria-label="Filter by status">
            <StatusFilter active={!status} label="All" onClick={() => resetPageAnd(setStatus, '')} />
            {stockUnitStatuses.map((item) => (
              <StatusFilter
                active={status === item}
                key={item}
                label={statusLabel[item]}
                onClick={() => resetPageAnd(setStatus, item)}
                status={item}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative w-full sm:min-w-[220px] sm:flex-1">
              <span className="sr-only">Search serial number, product name, or SKU</span>
              <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#9CA3AF]" size={16} />
              <input
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                placeholder="Search serial number, product, or SKU"
                value={search}
              />
            </label>
            <label>
              <span className="sr-only">Filter by product</span>
              <select
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[180px] sm:w-auto"
                onChange={(event) => resetPageAnd(setProduct, event.target.value)}
                value={product}
              >
                <option value="">All products</option>
                {(productsQuery.data ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            {warehouses.length > 1 && (
              <label>
                <span className="sr-only">Filter by warehouse</span>
                <select
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[180px] sm:w-auto"
                  onChange={(event) => resetPageAnd(setWarehouse, event.target.value)}
                  value={warehouse}
                >
                  <option value="">All warehouses</option>
                  {warehouses.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </label>
            )}
            {(productsQuery.isError || warehousesQuery.isError) && (
              <p className="w-full text-xs text-rose-700 dark:text-rose-300" role="alert">
                {productsQuery.isError
                  ? `Products: ${parseApiError(productsQuery.error).message}`
                  : `Warehouses: ${parseApiError(warehousesQuery.error).message}`}
              </p>
            )}
          </div>
        </div>

        {stockUnitsQuery.isLoading ? (
          <div aria-busy="true" className="space-y-3 p-5" role="status">
            {Array.from({ length: 5 }, (_, index) => (
              <div className="h-12 animate-pulse rounded-md bg-slate-100 dark:bg-[#2A2E35]" key={index} />
            ))}
            <span className="sr-only">Loading stock units…</span>
          </div>
        ) : stockUnitsQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(stockUnitsQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void stockUnitsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : stockUnits.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">No stock units found</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust your filters or add opening stock to get started.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Serial number</th>
                  <th className="px-4 py-3">Product</th>
                  {warehouses.length > 1 && <th className="px-4 py-3">Warehouse</th>}
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Cost price</th>}
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {stockUnits.map((unit) => (
                  <tr className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]" key={unit.id}>
                    <td className="px-4 py-3">
                      <button
                        className="font-mono text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-blue-700 dark:text-[#E5E7EB] dark:decoration-[#56606D] dark:hover:text-blue-300"
                        onClick={() => setSelectedUnitId(unit.id)}
                        type="button"
                      >
                        {unit.serial_number}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-[#E5E7EB]">{unit.product_name}</p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">{unit.product_sku || 'No SKU'}</p>
                    </td>
                    {warehouses.length > 1 && <td className="px-4 py-3">{unit.warehouse_name}</td>}
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass[unit.status]}`}>
                        {statusLabel[unit.status]}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right tabular-nums">{formatAmount(unit.cost_price)}</td>
                    )}
                    <td className="max-w-[200px] px-4 py-3">
                      <p className="truncate text-slate-600 dark:text-[#9CA3AF]" title={unit.notes || undefined}>{unit.notes || '—'}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-[#9CA3AF]">{formatDate(unit.updated_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          className="rounded px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#343942]"
                          onClick={() => setSelectedUnitId(unit.id)}
                          type="button"
                        >
                          View
                        </button>
                        {isAdmin && unit.status === 'IN_STOCK' && (
                          <button
                            className="rounded px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                            onClick={() => openDamagedModal(unit)}
                            type="button"
                          >
                            Mark damaged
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

        {!stockUnitsQuery.isLoading && !stockUnitsQuery.isError && pagination && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-[#343942]">
            <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
              {pagination.count.toLocaleString('en-IN')} units · Page {page.toLocaleString('en-IN')} of {Math.max(pagination.total_pages, 1).toLocaleString('en-IN')}
            </p>
            <div className="flex gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                type="button"
              >
                Previous
              </button>
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={page >= pagination.total_pages}
                onClick={() => setPage((current) => current + 1)}
                type="button"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {isAdmin && isOpeningDrawerOpen && (
        <OpeningStockDrawer onClose={() => setIsOpeningDrawerOpen(false)} />
      )}
      {selectedUnitId !== null && (
        <StockUnitDetailDrawer
          onClose={() => setSelectedUnitId(null)}
          onMarkDamaged={openDamagedModal}
          unitId={selectedUnitId}
        />
      )}
      {isAdmin && unitToDamage && (
        <MarkDamagedModal
          onClose={() => setUnitToDamage(null)}
          unit={unitToDamage}
        />
      )}
    </div>
  )
}

function StatusFilter({
  active,
  label,
  onClick,
  status,
}: {
  active: boolean
  label: string
  onClick: () => void
  status?: StockUnitStatus
}) {
  const activeClass = status ? statusClass[status] : 'bg-slate-900 text-white dark:bg-[#3B82F6] dark:text-white'
  const inactiveClass = 'border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-[#343942] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
  return (
    <button
      aria-pressed={active}
      className={`rounded-md px-3 py-1.5 text-xs font-medium ${active ? activeClass : inactiveClass}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  )
}

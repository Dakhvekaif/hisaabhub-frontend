import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { X } from 'lucide-react'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { getStockUnit, type StockUnit } from './stockUnitsApi'

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function statusClass(status: StockUnit['status']): string {
  if (status === 'IN_STOCK') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (status === 'DAMAGED') {
    return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
  }
  if (status === 'RETURNED') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
}

export function StockUnitDetailDrawer({
  unitId,
  onClose,
  onMarkDamaged,
}: {
  unitId: number
  onClose: () => void
  onMarkDamaged: (unit: StockUnit) => void
}) {
  const { user } = useAuth()
  const isAdmin = isCompanyAdmin(user)
  const detailQuery = useQuery({
    queryKey: ['stock-unit', unitId],
    queryFn: () => getStockUnit(unitId),
    enabled: Number.isSafeInteger(unitId) && unitId > 0,
  })
  const unit = detailQuery.data
  const isNotFound =
    detailQuery.isError &&
    axios.isAxiosError(detailQuery.error) &&
    detailQuery.error.response?.status === 404

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <button
        aria-label="Close stock unit details"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="stock-unit-detail-title"
        aria-modal="true"
        className="relative flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-[#343942]">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]" id="stock-unit-detail-title">
              Stock unit details
            </h2>
            <p className="mt-1 font-mono text-sm text-slate-500 dark:text-[#9CA3AF]">
              {unit?.serial_number ?? 'Serialized inventory record'}
            </p>
          </div>
          <button
            aria-label="Close stock unit details"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        {detailQuery.isLoading ? (
          <div aria-busy="true" className="space-y-4 p-6" role="status">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="h-12 animate-pulse rounded-md bg-slate-100 dark:bg-[#2A2E35]" key={index} />
            ))}
            <span className="sr-only">Loading stock unit details…</span>
          </div>
        ) : detailQuery.isError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {isNotFound
                ? 'This stock unit was not found. It may have been removed.'
                : parseApiError(detailQuery.error).message}
            </p>
            {!isNotFound && (
              <button
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                onClick={() => void detailQuery.refetch()}
                type="button"
              >
                Try again
              </button>
            )}
          </div>
        ) : !unit ? (
          <div className="flex flex-1 items-center justify-center px-6 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Stock unit details are unavailable.
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <section className="space-y-4">
                <DetailRow label="Serial number">
                  <span className="font-mono">{unit.serial_number}</span>
                </DetailRow>
                <DetailRow label="Status">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(unit.status)}`}>
                    {unit.status.replace('_', ' ')}
                  </span>
                </DetailRow>
                <DetailRow label="Product">
                  <span className="font-medium text-slate-900 dark:text-[#E5E7EB]">{unit.product_name}</span>
                  <span className="mt-0.5 block font-mono text-xs text-slate-500 dark:text-[#9CA3AF]">{unit.product_sku || 'No SKU'}</span>
                </DetailRow>
                <DetailRow label="Warehouse">{unit.warehouse_name}</DetailRow>
                {isAdmin && (
                  <DetailRow label="Cost price">
                    <span className="tabular-nums">{formatAmount(unit.cost_price)}</span>
                  </DetailRow>
                )}
                <DetailRow label="Created">{formatDate(unit.created_at)}</DetailRow>
                <DetailRow label="Last updated">{formatDate(unit.updated_at)}</DetailRow>
              </section>

              {unit.notes && (
                <section className="border-t border-slate-200 pt-5 dark:border-[#343942]">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Notes &amp; history</h3>
                  <p className="mt-2 whitespace-pre-line break-words text-sm text-slate-600 dark:text-[#9CA3AF]">{unit.notes}</p>
                </section>
              )}
            </div>
            {isAdmin && unit.status === 'IN_STOCK' && (
              <footer className="flex justify-end border-t border-slate-200 px-6 py-4 dark:border-[#343942]">
                <button
                  className="rounded-md border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                  onClick={() => onMarkDamaged(unit)}
                  type="button"
                >
                  Mark damaged
                </button>
              </footer>
            )}
          </>
        )}
      </section>
    </div>
  )
}

function DetailRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1 sm:grid-cols-[140px_1fr] sm:gap-4">
      <dt className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">{label}</dt>
      <dd className="break-words text-sm text-slate-700 dark:text-[#E5E7EB]">{children}</dd>
    </div>
  )
}

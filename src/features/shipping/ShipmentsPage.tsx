import axios from 'axios'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, parseApiError } from '../../lib/format'
import { hasModuleAccess } from '../../lib/modules'
import { useAuth } from '../auth/AuthContext'
import { ShipmentFormDrawer } from './ShipmentFormDrawer'
import {
  deliveryStatuses,
  getSafeTrackingUrl,
  listShipmentInvoices,
  type DeliveryStatus,
  type Shipment,
} from './shippingApi'

const pageSize = 20
type StatusFilter = 'ALL' | DeliveryStatus

function getStatusClass(status: string): string {
  if (status === 'PENDING') {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  }
  if (status === 'SHIPPED') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  }
  if (status === 'DELIVERED') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
}

function getLoadErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403) {
      return 'You do not have access to shipment records. Ask your administrator to check the SHIPPING module access.'
    }
    if (error.response?.status === 404) {
      return 'Shipment records could not be found. Try again, or contact your administrator if the issue continues.'
    }
  }
  return parseApiError(error).message
}

function matchesSearch(shipment: Shipment, invoiceId: number, invoiceNo: string | null, search: string) {
  const term = search.trim().toLocaleLowerCase()
  if (!term) return true
  return [
    shipment.tracking_number,
    shipment.shipping_company,
    shipment.recipient_name,
    shipment.recipient_phone,
    shipment.shipping_address,
    invoiceNo,
    String(invoiceId),
  ].some((value) => value?.toLocaleLowerCase().includes(term))
}

export function ShipmentsPage() {
  const { user } = useAuth()
  const canAccessShipping = hasModuleAccess(user, 'SHIPPING')
  const canAccessBilling = hasModuleAccess(user, 'BILLING')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<{
    invoiceId: number
    shipment: Shipment
  } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const shipmentsQuery = useQuery({
    queryKey: ['shipments', user?.id],
    queryFn: listShipmentInvoices,
    enabled: canAccessShipping,
    staleTime: 30_000,
  })

  const matchingShipments = useMemo(() => {
    const invoices = shipmentsQuery.data ?? []
    return invoices.flatMap((invoice) => {
      const shipment = invoice.shipment
      if (!shipment || (status !== 'ALL' && shipment.delivery_status !== status)) {
        return []
      }
      if (!matchesSearch(shipment, invoice.id, invoice.invoice_no, debouncedSearch)) {
        return []
      }
      return [{ invoice, shipment }]
    })
  }, [debouncedSearch, shipmentsQuery.data, status])
  const totalPages = Math.max(Math.ceil(matchingShipments.length / pageSize), 1)
  const visibleShipments = matchingShipments.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  if (!canAccessShipping) return null

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
          Shipments
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
          Track dispatch and delivery for confirmed sales invoices.
        </p>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-4 border-b border-slate-200 p-4 dark:border-[#343942]">
          <label className="relative block w-full sm:min-w-[220px] sm:w-auto">
            <span className="sr-only">Search shipments</span>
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
              placeholder="Search tracking, courier, recipient, or invoice"
              value={search}
            />
          </label>
          <div aria-label="Filter shipments by delivery status" className="flex flex-wrap gap-2" role="group">
            {(['ALL', ...deliveryStatuses] as const).map((value) => (
              <button
                aria-pressed={status === value}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  status === value
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }`}
                key={value}
                onClick={() => {
                  setStatus(value)
                  setPage(1)
                }}
                type="button"
              >
                {value === 'ALL' ? 'All' : value}
              </button>
            ))}
          </div>
        </div>

        {shipmentsQuery.isLoading ? (
          <div aria-busy="true" className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  {['Invoice', 'Recipient & destination', 'Courier & tracking', 'Dispatch date', 'Status', ''].map((heading) => (
                    <th className="px-4 py-3" key={heading}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 5 }, (_, index) => (
                  <tr aria-hidden="true" className="border-t border-slate-100 dark:border-[#343942]" key={index}>
                    <td className="px-4 py-5"><div className="h-4 w-24 rounded bg-slate-100 dark:bg-[#2A2E35]" /></td>
                    <td className="px-4 py-5"><div className="h-4 w-40 rounded bg-slate-100 dark:bg-[#2A2E35]" /></td>
                    <td className="px-4 py-5"><div className="h-4 w-36 rounded bg-slate-100 dark:bg-[#2A2E35]" /></td>
                    <td className="px-4 py-5"><div className="h-4 w-24 rounded bg-slate-100 dark:bg-[#2A2E35]" /></td>
                    <td className="px-4 py-5"><div className="h-5 w-20 rounded-full bg-slate-100 dark:bg-[#2A2E35]" /></td>
                    <td className="px-4 py-5"><div className="h-8 w-16 rounded bg-slate-100 dark:bg-[#2A2E35]" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <span className="sr-only">Loading shipments…</span>
          </div>
        ) : shipmentsQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {getLoadErrorMessage(shipmentsQuery.error)}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void shipmentsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : matchingShipments.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              {shipmentsQuery.data?.length
                ? 'No shipments match these filters'
                : 'No shipments yet'}
            </p>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-[#9CA3AF]">
              {shipmentsQuery.data?.length
                ? 'Adjust the search or status filter to find a shipment.'
                : 'Attach a shipment from a confirmed sales invoice to see tracking details here.'}
            </p>
          </div>
        ) : (
          <>
            <div className="w-full min-w-0 overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                  <tr>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Recipient &amp; destination</th>
                    <th className="px-4 py-3">Courier &amp; tracking</th>
                    <th className="px-4 py-3">Dispatch date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                  {visibleShipments.map(({ invoice, shipment }) => {
                    const trackingUrl = getSafeTrackingUrl(shipment.tracking_url)
                    return (
                      <tr className="align-top text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]" key={shipment.id}>
                        <td className="px-4 py-3">
                          {canAccessBilling ? (
                            <Link
                              className="font-medium tabular-nums text-slate-900 hover:underline dark:text-[#E5E7EB]"
                              to={`/sales/${invoice.id}`}
                            >
                              {invoice.invoice_no ?? `Invoice ${invoice.id}`}
                            </Link>
                          ) : (
                            <span className="font-medium tabular-nums text-slate-900 dark:text-[#E5E7EB]">
                              {invoice.invoice_no ?? `Invoice ${invoice.id}`}
                            </span>
                          )}
                        </td>
                        <td className="max-w-[280px] px-4 py-3">
                          <p className="font-medium">{shipment.recipient_name || '—'}</p>
                          {shipment.recipient_phone && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                              {shipment.recipient_phone}
                            </p>
                          )}
                          <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500 dark:text-[#9CA3AF]">
                            {shipment.shipping_address || 'No destination address'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{shipment.shipping_company}</p>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-mono text-xs tabular-nums">
                              {shipment.tracking_number || 'No tracking number'}
                            </span>
                            {trackingUrl && (
                              <a
                                aria-label={`Track shipment ${shipment.tracking_number ?? ''}`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:underline dark:text-[#9CA3AF]"
                                href={trackingUrl}
                                rel="noopener noreferrer"
                                target="_blank"
                              >
                                Track <ExternalLink aria-hidden="true" size={12} />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {shipment.dispatch_date ? formatDate(shipment.dispatch_date) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClass(shipment.delivery_status)}`}>
                            {shipment.delivery_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                            onClick={() => setEditing({ invoiceId: invoice.id, shipment })}
                            type="button"
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-[#343942]">
              <p className="text-xs text-slate-500 tabular-nums dark:text-[#9CA3AF]">
                Page {page.toLocaleString('en-IN')} of {totalPages.toLocaleString('en-IN')}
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
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {editing && (
        <ShipmentFormDrawer
          invoiceId={editing.invoiceId}
          onClose={() => setEditing(null)}
          shipment={editing.shipment}
        />
      )}
    </div>
  )
}

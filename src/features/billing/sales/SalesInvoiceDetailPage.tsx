import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  Pencil,
  RotateCcw,
  Truck,
  Wallet,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { PaymentFormDrawer } from '../../accounting/payments/PaymentFormDrawer'
import { ShipmentFormDrawer } from '../../shipping/ShipmentFormDrawer'
import {
  getSafeTrackingUrl,
  getShipmentPayload,
  invalidateShipmentQueries,
  saveInvoiceShipment,
  type Shipment,
} from '../../shipping/shippingApi'
import {
  cancelSalesInvoice,
  confirmSalesInvoice,
  deleteDraftSalesInvoice,
  downloadSalesInvoicePdf,
  getSalesInvoice,
  type SalesInvoice,
} from './salesApi'
import { InvoicePaymentBadge, InvoiceStatusBadge } from './InvoiceBadges'

type PendingAction = 'confirm' | 'cancel' | 'delete' | null

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function getStockUnitCount(value: unknown): number | undefined {
  if (
    Array.isArray(value) &&
    value.every(
      (unitId) =>
        typeof unitId === 'number' &&
        Number.isInteger(unitId) &&
        unitId > 0,
    )
  ) {
    return value.length
  }
  return undefined
}

function getAssignedUnitIdentifiers(
  item: SalesInvoice['items'][number],
): string[] {
  const stockUnitCount = getStockUnitCount(item.stock_unit_ids)
  if (stockUnitCount && Array.isArray(item.stock_unit_ids)) {
    return item.stock_unit_ids.map((id) => `id:${id}`)
  }
  return item.serial_numbers.map(
    (serialNumber) => `serial:${item.product}:${serialNumber}`,
  )
}

function getAssignedUnitCount(
  item: SalesInvoice['items'][number],
): number {
  const idCount = getStockUnitCount(item.stock_unit_ids)
  if (idCount) return idCount
  return Array.isArray(item.serial_numbers) ? item.serial_numbers.length : 0
}

function getWarningText(warning: unknown): string {
  if (typeof warning === 'string') return warning
  try {
    return JSON.stringify(warning) ?? String(warning)
  } catch {
    return String(warning)
  }
}

function getDeliveryStatusClass(status: string): string {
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

function ShipmentDetails({
  shipment,
  onUpdate,
  onMarkDelivered,
  isMarkingDelivered,
}: {
  shipment: Shipment
  onUpdate: () => void
  onMarkDelivered: () => void
  isMarkingDelivered: boolean
}) {
  const trackingUrl = getSafeTrackingUrl(shipment.tracking_url)

  async function copyTrackingNumber() {
    if (!shipment.tracking_number) return
    try {
      if (!navigator.clipboard?.writeText) {
        toast.error('Copying is not available in this browser.')
        return
      }
      await navigator.clipboard.writeText(shipment.tracking_number)
      toast.success('Tracking number copied.')
    } catch {
      toast.error('Could not copy the tracking number.')
    }
  }

  return (
    <div className="space-y-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getDeliveryStatusClass(shipment.delivery_status)}`}>
          {shipment.delivery_status}
        </span>
        <div className="flex flex-wrap gap-2">
          {shipment.delivery_status !== 'DELIVERED' && (
            <button
              className="rounded-md border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
              disabled={isMarkingDelivered}
              onClick={onMarkDelivered}
              type="button"
            >
              {isMarkingDelivered ? 'Updating…' : 'Mark Delivered'}
            </button>
          )}
          <button
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            onClick={onUpdate}
            type="button"
          >
            Update Shipment
          </button>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Shipping company</dt>
          <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
            {shipment.shipping_company}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Tracking number</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-900 dark:text-[#E5E7EB]">
            {shipment.tracking_number ? (
              <>
                <span className="font-mono tabular-nums">{shipment.tracking_number}</span>
                <button
                  aria-label="Copy tracking number"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
                  onClick={() => void copyTrackingNumber()}
                  type="button"
                >
                  <Copy aria-hidden="true" size={14} />
                </button>
              </>
            ) : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Dispatch date</dt>
          <dd className="mt-1 text-sm tabular-nums text-slate-900 dark:text-[#E5E7EB]">
            {shipment.dispatch_date ? formatDate(shipment.dispatch_date) : '—'}
          </dd>
        </div>
        {trackingUrl && (
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Tracking link</dt>
            <dd className="mt-1 text-sm">
              <a
                className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline dark:text-[#E5E7EB]"
                href={trackingUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                Open tracking page <ExternalLink aria-hidden="true" size={13} />
              </a>
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Recipient</dt>
          <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
            {shipment.recipient_name || '—'}
            {shipment.recipient_phone && (
              <span className="mt-0.5 block text-slate-500 dark:text-[#9CA3AF]">
                {shipment.recipient_phone}
              </span>
            )}
          </dd>
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Shipping address</dt>
          <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-900 dark:text-[#E5E7EB]">
            {shipment.shipping_address || '—'}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function ConfirmationDialog({
  action,
  invoice,
  isPending,
  onCancel,
  onConfirm,
}: {
  action: PendingAction
  invoice: SalesInvoice
  isPending: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!action) return null
  const content = {
    confirm: {
      title: 'Confirm this sales invoice?',
      message:
        'The server will confirm the invoice and update serialized stock. Review the customer, totals, and stock units before continuing.',
      button: 'Confirm invoice',
    },
    cancel: {
      title: 'Cancel this sales invoice?',
      message:
        'This action cannot be undone. Confirmed invoices with any payment received cannot be cancelled.',
      button: 'Cancel invoice',
    },
    delete: {
      title: 'Delete this draft?',
      message: 'This draft invoice will be permanently deleted.',
      button: 'Delete draft',
    },
  }[action]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <section
        aria-labelledby="invoice-action-title"
        aria-modal="true"
        className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
        role="alertdialog"
      >
        <h2
          className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
          id="invoice-action-title"
        >
          {content.title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
          {content.message}
        </p>
        <p className="mt-2 text-xs text-slate-500 dark:text-[#9CA3AF]">
          {invoice.invoice_no ?? 'Draft (Unassigned)'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            disabled={isPending}
            onClick={onCancel}
            type="button"
          >
            Go back
          </button>
          <button
            className={`rounded-md px-3 py-2 text-sm font-medium text-white disabled:opacity-50 ${
              action === 'delete' || action === 'cancel'
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-slate-900 hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]'
            }`}
            disabled={isPending}
            onClick={onConfirm}
            type="button"
          >
            {isPending ? 'Working…' : content.button}
          </button>
        </div>
      </section>
    </div>
  )
}

export function SalesInvoiceDetailPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { invoiceId: rawInvoiceId } = useParams()
  const invoiceId = Number(rawInvoiceId)
  const validInvoiceId =
    Number.isSafeInteger(invoiceId) && invoiceId > 0
      ? invoiceId
      : undefined
  const canAccessBilling = hasModuleAccess(user, 'BILLING')
  const canCancel = isCompanyAdmin(user)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [confirmationWarnings, setConfirmationWarnings] = useState<string[]>([])
  const [shipmentDrawerOpen, setShipmentDrawerOpen] = useState(false)
  const [paymentDrawerOpen, setPaymentDrawerOpen] = useState(false)
  const invoiceQuery = useQuery({
    queryKey: ['sales-invoice', user?.id, validInvoiceId],
    queryFn: () => {
      if (validInvoiceId === undefined) {
        throw new Error('A valid invoice ID is required.')
      }
      return getSalesInvoice(validInvoiceId)
    },
    enabled: canAccessBilling && validInvoiceId !== undefined,
  })

  async function invalidateInvoiceData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] }),
      queryClient.invalidateQueries({
        queryKey: ['sales-invoice', user?.id, validInvoiceId],
      }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-units'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
  }

  const confirmMutation = useMutation({
    mutationFn: confirmSalesInvoice,
    onSuccess: async (result) => {
      await invalidateInvoiceData()
      const warnings = Array.isArray(result.warnings)
        ? result.warnings.map(getWarningText).filter(Boolean)
        : []
      setConfirmationWarnings(warnings)
      setPendingAction(null)
      if (warnings.length > 0) {
        toast.warning(`Invoice confirmed. ${warnings.join(' ')}`)
      } else {
        toast.success('Sales invoice confirmed.')
      }
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const cancelMutation = useMutation({
    mutationFn: cancelSalesInvoice,
    onSuccess: async () => {
      await invalidateInvoiceData()
      setPendingAction(null)
      toast.success('Sales invoice cancelled.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteDraftSalesInvoice,
    onSuccess: async () => {
      await invalidateInvoiceData()
      toast.success('Draft sales invoice deleted.')
      navigate('/sales')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const pdfMutation = useMutation({
    mutationFn: downloadSalesInvoicePdf,
    onError: (error) => toast.error(parseApiError(error).message),
  })
  const markDeliveredMutation = useMutation({
    mutationFn: ({
      id,
      shipment,
    }: {
      id: number
      shipment: Shipment
    }) =>
      saveInvoiceShipment(id, {
        ...getShipmentPayload(shipment),
        delivery_status: 'DELIVERED',
      }),
    onSuccess: async (_shipment, variables) => {
      await invalidateShipmentQueries(queryClient, variables.id)
      toast.success('Shipment marked delivered.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!canAccessBilling) return null
  if (!validInvoiceId) {
    return (
      <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
        This invoice link is not valid.
      </p>
    )
  }
  if (invoiceQuery.isLoading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Loading sales invoice…
      </div>
    )
  }
  if (invoiceQuery.isError) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
          {parseApiError(invoiceQuery.error).message}
        </p>
        <button
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium dark:border-[#343942]"
          onClick={() => void invoiceQuery.refetch()}
          type="button"
        >
          Try again
        </button>
      </div>
    )
  }

  const invoice = invoiceQuery.data
  if (!invoice) return null
  const stockAssignmentsReady =
    invoice.items.length > 0 &&
    invoice.items.every(
      (item) => getAssignedUnitCount(item) === item.quantity,
    ) &&
    new Set(invoice.items.flatMap(getAssignedUnitIdentifiers)).size ===
      invoice.items.reduce(
        (total, item) => total + getAssignedUnitCount(item),
        0,
      )
  const paidAmount = Number(invoice.paid_amount)
  const hasPayment =
    Number.isFinite(paidAmount) && paidAmount > 0
  const canCancelInvoice =
    Number.isFinite(paidAmount) && paidAmount === 0
  const canRecordPayment =
    isCompanyAdmin(user) &&
    hasModuleAccess(user, 'ACCOUNTING') &&
    invoice.status === 'CONFIRMED' &&
    invoice.payment_status !== 'PAID'
  const isMutating =
    confirmMutation.isPending ||
    cancelMutation.isPending ||
    deleteMutation.isPending

  function performPendingAction() {
    if (!invoice) return
    if (pendingAction === 'confirm') confirmMutation.mutate(invoice.id)
    if (pendingAction === 'cancel') cancelMutation.mutate(invoice.id)
    if (pendingAction === 'delete') deleteMutation.mutate(invoice.id)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            aria-label="Back to sales invoices"
            className="mt-0.5 rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            to="/sales"
          >
            <ArrowLeft aria-hidden="true" size={18} />
          </Link>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
              Sales invoice
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-[#E5E7EB]">
              {invoice.invoice_no ?? 'Draft (Unassigned)'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              {invoice.customer_display_name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {invoice.status === 'DRAFT' && (
            <>
              <Link
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                to={`/sales/${invoice.id}/edit`}
              >
                <Pencil aria-hidden="true" size={15} />
                Edit draft
              </Link>
              <button
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                disabled={!stockAssignmentsReady || confirmMutation.isPending}
                onClick={() => setPendingAction('confirm')}
                title={
                  stockAssignmentsReady
                    ? 'Confirm this invoice'
                    : 'Assign exactly one available stock unit per invoice quantity before confirmation.'
                }
                type="button"
              >
                Confirm invoice
              </button>
              <button
                aria-label="Delete draft invoice"
                className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                onClick={() => setPendingAction('delete')}
                type="button"
              >
                Delete draft
              </button>
            </>
          )}
          {invoice.status === 'CONFIRMED' && (
            <>
              <button
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={pdfMutation.isPending}
                onClick={() => pdfMutation.mutate(invoice)}
                type="button"
              >
                {pdfMutation.isPending ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                ) : (
                  <Download aria-hidden="true" size={15} />
                )}
                Download PDF
              </button>
              {canRecordPayment && (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                  onClick={() => setPaymentDrawerOpen(true)}
                  type="button"
                >
                  <Wallet aria-hidden="true" size={15} />
                  Record Payment
                </button>
              )}
              {canCancel && (
                <button
                  className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                  disabled={!canCancelInvoice || cancelMutation.isPending}
                  onClick={() => setPendingAction('cancel')}
                  title={
                    hasPayment
                      ? 'Invoices with payments received cannot be cancelled.'
                      : canCancelInvoice
                        ? 'Cancel this confirmed invoice'
                        : 'Payment amount could not be verified. Refresh the invoice before cancelling.'
                  }
                  type="button"
                >
                  Cancel invoice
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {confirmationWarnings.length > 0 && (
        <div
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
          role="status"
        >
          <p className="font-semibold">Invoice confirmed with warnings</p>
          <ul className="mt-1 list-inside list-disc">
            {confirmationWarnings.map((warning, index) => (
              <li key={`${index}-${warning}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {invoice.status === 'DRAFT' && !stockAssignmentsReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <p>
            This draft needs exactly one available stock unit per line quantity before it can be confirmed.
          </p>
          <Link className="whitespace-nowrap font-medium underline" to={`/sales/${invoice.id}/edit`}>
            Fix stock units
          </Link>
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-[#343942] sm:px-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Invoice details
          </h2>
          <div className="flex items-center gap-2">
            <InvoiceStatusBadge status={invoice.status} />
            <InvoicePaymentBadge status={invoice.payment_status} />
          </div>
        </div>
        <dl className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Customer</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              {invoice.customer_display_name}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Invoice date</dt>
            <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
              {formatDate(invoice.invoice_date)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Due date</dt>
            <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
              {formatDate(invoice.due_date)}
              {invoice.is_overdue && (
                <span className="ml-2 inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  Overdue
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Tax treatment</dt>
            <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
              {invoice.tax_type === 'INTRA_STATE'
                ? 'Intra-state (CGST + SGST)'
                : invoice.tax_type === 'INTER_STATE'
                  ? 'Inter-state (IGST)'
                  : 'No tax'}
            </dd>
          </div>
          {invoice.customer_gstin && (
            <div>
              <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Customer GSTIN</dt>
              <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
                {invoice.customer_gstin}
              </dd>
            </div>
          )}
          {invoice.billing_address && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Billing address</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-900 dark:text-[#E5E7EB]">
                {invoice.billing_address}
              </dd>
            </div>
          )}
          {invoice.notes && (
            <div className="sm:col-span-2 lg:col-span-4">
              <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Notes</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-900 dark:text-[#E5E7EB]">
                {invoice.notes}
              </dd>
            </div>
          )}
        </dl>
      </section>

      {hasModuleAccess(user, 'SHIPPING') && invoice.status === 'CONFIRMED' && (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-[#343942] sm:px-5">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
              <Truck aria-hidden="true" size={16} />
              Shipment &amp; Dispatch
            </h2>
            {!invoice.shipment && (
              <button
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                onClick={() => setShipmentDrawerOpen(true)}
                type="button"
              >
                + Attach Shipment
              </button>
            )}
          </header>
          {invoice.shipment ? (
            <ShipmentDetails
              isMarkingDelivered={markDeliveredMutation.isPending}
              onMarkDelivered={() => {
                if (invoice.shipment) {
                  markDeliveredMutation.mutate({
                    id: invoice.id,
                    shipment: invoice.shipment,
                  })
                }
              }}
              onUpdate={() => setShipmentDrawerOpen(true)}
              shipment={invoice.shipment}
            />
          ) : (
            <div className="px-4 py-6 text-sm text-slate-500 dark:text-[#9CA3AF] sm:px-5">
              No shipment is attached to this invoice yet. Add courier details to track dispatch and delivery.
            </div>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <header className="border-b border-slate-200 px-4 py-3 dark:border-[#343942] sm:px-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            Invoice items
          </h2>
        </header>
        <div className="w-full min-w-0 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-2.5 sm:px-5">Product</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit price</th>
                <th className="px-3 py-2.5 text-right">Tax</th>
                <th className="px-4 py-2.5 text-right sm:px-5">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
              {invoice.items.map((item) => (
                <tr className="text-slate-700 dark:text-[#E5E7EB]" key={item.id}>
                  <td className="px-4 py-3 sm:px-5">
                    <p className="font-medium">{item.product_name}</p>
                    {item.description && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {item.description}
                      </p>
                    )}
                    {item.serial_numbers.length > 0 && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                        Serials: {item.serial_numbers.join(', ')}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {item.quantity.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatAmount(item.unit_price)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatAmount(item.tax_amount)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums sm:px-5">
                    {formatAmount(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ml-auto max-w-sm space-y-2 border-t border-slate-200 px-4 py-4 dark:border-[#343942] sm:px-5">
          <div className="flex justify-between gap-4 text-sm text-slate-600 dark:text-[#9CA3AF]">
            <span>Subtotal</span>
            <span className="text-right tabular-nums">{formatAmount(invoice.subtotal)}</span>
          </div>
          {invoice.tax_type === 'INTRA_STATE' ? (
            <>
              <div className="flex justify-between gap-4 text-sm text-slate-600 dark:text-[#9CA3AF]">
                <span>CGST</span>
                <span className="text-right tabular-nums">{formatAmount(invoice.cgst_total)}</span>
              </div>
              <div className="flex justify-between gap-4 text-sm text-slate-600 dark:text-[#9CA3AF]">
                <span>SGST</span>
                <span className="text-right tabular-nums">{formatAmount(invoice.sgst_total)}</span>
              </div>
            </>
          ) : invoice.tax_type === 'INTER_STATE' ? (
            <div className="flex justify-between gap-4 text-sm text-slate-600 dark:text-[#9CA3AF]">
              <span>IGST</span>
              <span className="text-right tabular-nums">{formatAmount(invoice.igst_total)}</span>
            </div>
          ) : null}
          <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
            <span>Grand total</span>
            <span className="text-right tabular-nums">{formatAmount(invoice.grand_total)}</span>
          </div>
          <div className="flex justify-between gap-4 text-sm text-slate-600 dark:text-[#9CA3AF]">
            <span>Paid</span>
            <span className="text-right tabular-nums">{formatAmount(invoice.paid_amount)}</span>
          </div>
        </div>
      </section>

      {invoice.status === 'CONFIRMED' && invoice.voucher_no && (
        <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
          Accounting voucher: <span className="tabular-nums">{invoice.voucher_no}</span>
        </p>
      )}
      {invoice.status === 'DRAFT' && !stockAssignmentsReady && (
        <Link
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-700 underline dark:text-[#E5E7EB]"
          to={`/sales/${invoice.id}/edit`}
        >
          <RotateCcw aria-hidden="true" size={14} />
          Edit or fix stock units
        </Link>
      )}

      <ConfirmationDialog
        action={pendingAction}
        invoice={invoice}
        isPending={isMutating}
        onCancel={() => setPendingAction(null)}
        onConfirm={performPendingAction}
      />
      {shipmentDrawerOpen && (
        <ShipmentFormDrawer
          invoiceId={invoice.id}
          onClose={() => setShipmentDrawerOpen(false)}
          shipment={invoice.shipment}
        />
      )}
      {paymentDrawerOpen && (
        <PaymentFormDrawer
          initialValues={{
            payment_type: 'RECEIPT_FROM_CUSTOMER',
            party: invoice.customer,
            partyName: invoice.customer_display_name,
            sales_invoice: invoice.id,
            salesInvoiceNo: invoice.invoice_no,
            suggestedAmount:
              Number(invoice.grand_total) - Number(invoice.paid_amount),
            lockInvoice: true,
          }}
          onClose={() => setPaymentDrawerOpen(false)}
        />
      )}
    </div>
  )
}

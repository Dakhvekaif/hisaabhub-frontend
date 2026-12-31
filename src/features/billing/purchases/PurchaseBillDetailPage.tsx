import axios from 'axios'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  LoaderCircle,
  Pencil,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import {
  PaymentFormDrawer,
  type PaymentFormInitialValues,
} from '../../accounting/payments/PaymentFormDrawer'
import {
  cancelPurchaseBill,
  confirmPurchaseBill,
  deleteDraftPurchaseBill,
  getPurchaseBill,
  type PurchaseBill,
  type PurchaseBillStatus,
} from './purchasesApi'

type PendingAction = 'confirm' | 'cancel' | 'delete' | null

function formatAmount(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function getStatusTone(status: PurchaseBillStatus): string {
  if (status === 'DRAFT') {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  }
  if (status === 'CONFIRMED') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
}

function getPaymentTone(status: PurchaseBill['payment_status']): string {
  if (status === 'PAID') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (status === 'PARTIAL') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
}

function exactApiMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data
    if (
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof data.error === 'object' &&
      data.error !== null &&
      'message' in data.error &&
      typeof data.error.message === 'string'
    ) {
      return data.error.message
    }
  }
  return parseApiError(error).message
}

function SerialNumberList({ serialNumbers }: { serialNumbers: string[] }) {
  const [expanded, setExpanded] = useState(false)
  const shouldCollapse = serialNumbers.length > 10
  const visibleSerials =
    shouldCollapse && !expanded ? serialNumbers.slice(0, 10) : serialNumbers

  if (serialNumbers.length === 0) {
    return <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">No serial numbers</p>
  }

  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5">
        {visibleSerials.map((serial, index) => (
          <li
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs tabular-nums text-slate-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]"
            key={`${serial}-${index}`}
          >
            {serial}
          </li>
        ))}
      </ul>
      {shouldCollapse && (
        <button
          className="text-xs font-medium text-slate-600 hover:underline dark:text-[#9CA3AF]"
          onClick={() => setExpanded(!expanded)}
          type="button"
        >
          {expanded ? 'Show fewer' : `Show all ${serialNumbers.length} serial numbers`}
        </button>
      )}
    </div>
  )
}

function ConfirmationDialog({
  action,
  bill,
  isPending,
  serialMismatch,
  onCancel,
  onConfirm,
}: {
  action: PendingAction
  bill: PurchaseBill
  isPending: boolean
  serialMismatch: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!action) return null
  const content = {
    confirm: {
      title: 'Confirm this purchase bill?',
      message:
        'Confirming creates IN_STOCK units for the serial numbers and posts a PUR-... purchase voucher.',
      button: 'Confirm bill',
    },
    cancel: {
      title: 'Cancel this purchase bill?',
      message:
        'This action cannot be undone. The bill cannot be cancelled if payment has been recorded or a linked serial has already been sold.',
      button: 'Cancel bill',
    },
    delete: {
      title: 'Delete this draft?',
      message: 'This purchase bill draft will be permanently deleted.',
      button: 'Delete draft',
    },
  }[action]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <section
        aria-labelledby="purchase-bill-action-title"
        aria-modal="true"
        className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
        role="alertdialog"
      >
        <h2
          className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
          id="purchase-bill-action-title"
        >
          {content.title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
          {content.message}
        </p>
        <p className="mt-2 text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
          {bill.vendor_bill_no || `Purchase bill #${bill.id}`}
        </p>
        {action === 'confirm' && serialMismatch && (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            Serial number counts must match each line quantity before confirmation.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            disabled={isPending}
            onClick={onCancel}
            type="button"
          >
            Keep bill
          </button>
          <button
            className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            disabled={isPending || (action === 'confirm' && serialMismatch)}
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

export function PurchaseBillDetailPage() {
  const { id: routeId } = useParams()
  const billId = Number(routeId)
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const isAuthorized = hasModuleAccess(user, 'BILLING')
  const isAdmin = isCompanyAdmin(user)
  const canRecordPayment = isAdmin && hasModuleAccess(user, 'ACCOUNTING')
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [showPaymentDrawer, setShowPaymentDrawer] = useState(false)
  const [actionError, setActionError] = useState<string | null>(
    (location.state as { actionError?: string } | null)?.actionError ?? null,
  )
  const billQuery = useQuery({
    queryKey: ['purchase-bill', billId],
    queryFn: () => getPurchaseBill(billId),
    enabled: isAuthorized && Number.isSafeInteger(billId) && billId > 0,
  })

  const confirmMutation = useMutation({ mutationFn: confirmPurchaseBill })
  const cancelMutation = useMutation({ mutationFn: cancelPurchaseBill })
  const deleteMutation = useMutation({ mutationFn: deleteDraftPurchaseBill })

  if (!isAuthorized) return null
  if (!Number.isSafeInteger(billId) || billId <= 0) {
    return <Navigate to="/purchases" replace />
  }

  if (billQuery.isLoading) {
    return (
      <div aria-busy="true" className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Loading purchase bill…
      </div>
    )
  }

  if (billQuery.isError) {
    const notFound = axios.isAxiosError(billQuery.error) && billQuery.error.response?.status === 404
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]">
          {notFound ? 'Purchase bill not found' : 'Could not load this purchase bill'}
        </h2>
        <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
          {parseApiError(billQuery.error).message}
        </p>
        <Link className="text-sm font-medium text-slate-700 hover:underline dark:text-[#E5E7EB]" to="/purchases">
          Back to purchase bills
        </Link>
      </div>
    )
  }

  const bill = billQuery.data
  if (!bill) return null
  const serialMismatch = bill.items.some(
    (item) => item.serial_numbers.length !== item.quantity,
  )
  const paidAmount = Number(bill.paid_amount)
  const hasPayment = Number.isFinite(paidAmount) && paidAmount > 0
  const remaining = Number(bill.grand_total) - paidAmount
  const isActionPending =
    confirmMutation.isPending || cancelMutation.isPending || deleteMutation.isPending

  async function invalidateBillQueries() {
    await Promise.all(
      [
        ['purchase-bills'],
        ['purchase-bill', billId],
        ['stock-units'],
        ['products'],
        ['low-stock'],
        ['dashboard'],
        ['parties'],
        ['reports'],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
  }

  async function performAction() {
    if (!pendingAction) return
    setActionError(null)
    try {
      if (pendingAction === 'confirm') {
        await confirmMutation.mutateAsync(billId)
        await invalidateBillQueries()
        toast.success('Purchase bill confirmed.')
      } else if (pendingAction === 'cancel') {
        await cancelMutation.mutateAsync(billId)
        await invalidateBillQueries()
        toast.success('Purchase bill cancelled.')
      } else {
        await deleteMutation.mutateAsync(billId)
        await invalidateBillQueries()
        toast.success('Purchase bill draft deleted.')
        navigate('/purchases')
      }
      setPendingAction(null)
    } catch (error) {
      const message = exactApiMessage(error)
      setActionError(message)
      toast.error(message)
    }
  }

  const initialPaymentValues: PaymentFormInitialValues = {
    payment_type: 'PAYMENT_TO_VENDOR',
    party: bill.vendor,
    partyName: bill.vendor_name,
    purchase_bill: bill.id,
    suggestedAmount: Number.isFinite(remaining) && remaining > 0 ? remaining : undefined,
    lockInvoice: true,
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]" to="/purchases">
            <ArrowLeft aria-hidden="true" size={14} /> Purchase bills
          </Link>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            {bill.vendor_bill_no || `Purchase bill #${bill.id}`}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">{bill.vendor_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {bill.status === 'DRAFT' && (
            <>
              <Link
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                to={`/purchases/${bill.id}/edit`}
              >
                <Pencil aria-hidden="true" size={15} /> Edit Draft
              </Link>
              <button
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                onClick={() => setPendingAction('confirm')}
                type="button"
              >
                Confirm Bill
              </button>
              <button
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                onClick={() => setPendingAction('delete')}
                type="button"
              >
                <Trash2 aria-hidden="true" size={15} /> Delete Draft
              </button>
            </>
          )}
          {bill.status === 'CONFIRMED' && canRecordPayment && bill.payment_status !== 'PAID' && (
            <button
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              onClick={() => setShowPaymentDrawer(true)}
              type="button"
            >
              <Wallet aria-hidden="true" size={15} /> Record Payment
            </button>
          )}
          {bill.status === 'CONFIRMED' && isAdmin && (
            <button
              className="rounded-md border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
              disabled={hasPayment}
              onClick={() => setPendingAction('cancel')}
              title={hasPayment ? 'A bill with recorded payments cannot be cancelled.' : undefined}
              type="button"
            >
              Cancel Bill
            </button>
          )}
        </div>
      </header>

      {actionError && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300" role="alert">
          <span>{actionError}</span>
          <button
            aria-label="Dismiss error"
            className="font-semibold"
            onClick={() => setActionError(null)}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusTone(bill.status)}`}>
              {bill.status === 'DRAFT' ? 'Draft' : bill.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled'}
            </span>
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getPaymentTone(bill.payment_status)}`}>
              {bill.payment_status === 'UNPAID' ? 'Unpaid' : bill.payment_status === 'PARTIAL' ? 'Partial' : 'Paid'}
            </span>
          </div>
          {bill.status === 'CONFIRMED' && bill.voucher_no && (
            <p className="text-sm text-slate-600 dark:text-[#9CA3AF]">
              Voucher <span className="font-medium tabular-nums text-slate-900 dark:text-[#E5E7EB]">{bill.voucher_no}</span>
            </p>
          )}
        </div>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Bill date</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-900 dark:text-[#E5E7EB]">{formatDate(bill.bill_date)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Due date</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-900 dark:text-[#E5E7EB]">{formatDate(bill.due_date)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Vendor bill number</dt>
            <dd className="mt-1 text-sm tabular-nums text-slate-900 dark:text-[#E5E7EB]">{bill.vendor_bill_no || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-[#9CA3AF]">Tax handling</dt>
            <dd className="mt-1 text-sm text-slate-900 dark:text-[#E5E7EB]">
              {bill.tax_type === 'INTRA_STATE' ? 'Intra-State (CGST + SGST)' : bill.tax_type === 'INTER_STATE' ? 'Inter-State (IGST)' : 'No tax'}
            </dd>
          </div>
        </dl>
        {bill.notes && (
          <div className="mt-4 border-t border-slate-100 pt-4 dark:border-[#343942]">
            <h3 className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">Notes</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800 dark:text-[#E5E7EB]">{bill.notes}</p>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-[#343942]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Bill items</h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-[#343942]">
          {bill.items.map((item) => (
            <article className="space-y-3 p-4" key={item.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">{item.product_name}</h4>
                  {item.description && <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">{item.description}</p>}
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">{item.warehouse_name || 'No warehouse'}</p>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-right text-xs sm:grid-cols-4">
                  <div><dt className="text-slate-500 dark:text-[#9CA3AF]">Quantity</dt><dd className="tabular-nums text-slate-800 dark:text-[#E5E7EB]">{item.quantity.toLocaleString('en-IN')}</dd></div>
                  <div><dt className="text-slate-500 dark:text-[#9CA3AF]">Unit price</dt><dd className="tabular-nums text-slate-800 dark:text-[#E5E7EB]">{formatAmount(item.unit_price)}</dd></div>
                  <div><dt className="text-slate-500 dark:text-[#9CA3AF]">Tax rate</dt><dd className="tabular-nums text-slate-800 dark:text-[#E5E7EB]">{item.tax_rate}%</dd></div>
                  <div><dt className="text-slate-500 dark:text-[#9CA3AF]">Line total</dt><dd className="tabular-nums font-medium text-slate-900 dark:text-[#E5E7EB]">{formatAmount(item.line_total)}</dd></div>
                </dl>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">Serial numbers ({item.serial_numbers.length.toLocaleString('en-IN')})</p>
                <SerialNumberList serialNumbers={item.serial_numbers} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="ml-auto max-w-md rounded-lg border border-slate-200 bg-white p-4 dark:border-[#343942] dark:bg-[#22252A]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">Totals</h3>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
            <dt>Subtotal</dt><dd className="text-right tabular-nums">{formatAmount(bill.subtotal)}</dd>
          </div>
          {bill.tax_type === 'INTRA_STATE' ? (
            <>
              <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]"><dt>CGST</dt><dd className="text-right tabular-nums">{formatAmount(bill.cgst_total)}</dd></div>
              <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]"><dt>SGST</dt><dd className="text-right tabular-nums">{formatAmount(bill.sgst_total)}</dd></div>
            </>
          ) : bill.tax_type === 'INTER_STATE' ? (
            <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]"><dt>IGST</dt><dd className="text-right tabular-nums">{formatAmount(bill.igst_total)}</dd></div>
          ) : null}
          <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]"><dt>Tax total</dt><dd className="text-right tabular-nums">{formatAmount(bill.tax_total)}</dd></div>
          <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold text-slate-900 dark:border-[#343942] dark:text-[#E5E7EB]">
            <dt>Grand total</dt><dd className="text-right tabular-nums">{formatAmount(bill.grand_total)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]"><dt>Paid</dt><dd className="text-right tabular-nums">{formatAmount(bill.paid_amount)}</dd></div>
          <div className="flex justify-between gap-4 text-slate-600 dark:text-[#9CA3AF]">
            <dt>Balance due</dt>
            <dd className="text-right tabular-nums">{Number.isFinite(remaining) ? formatINR(Math.max(remaining, 0)) : '—'}</dd>
          </div>
        </dl>
      </section>

      <ConfirmationDialog
        action={pendingAction}
        bill={bill}
        isPending={isActionPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void performAction()}
        serialMismatch={serialMismatch}
      />
      {showPaymentDrawer && (
        <PaymentFormDrawer
          initialValues={initialPaymentValues}
          onClose={() => {
            setShowPaymentDrawer(false)
            void billQuery.refetch()
          }}
        />
      )}
    </div>
  )
}

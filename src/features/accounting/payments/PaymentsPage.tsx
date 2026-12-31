import { useDeferredValue, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { formatDate, formatINR, parseApiError } from '../../../lib/format'
import { hasModuleAccess, isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import {
  cancelPayment,
  listPayments,
  type Payment,
  type PaymentStatus,
  type PaymentType,
} from './paymentsApi'
import {
  PaymentFormDrawer,
  type PaymentFormInitialValues,
} from './PaymentFormDrawer'

const pageSize = 20
type PaymentTypeFilter = 'ALL' | PaymentType
type PaymentStatusFilter = 'ALL' | PaymentStatus

const paymentTypeTabs: Array<{
  value: PaymentTypeFilter
  label: string
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'RECEIPT_FROM_CUSTOMER', label: 'Receipts' },
  { value: 'PAYMENT_TO_VENDOR', label: 'Vendor Payments' },
]

function formatAmount(value: string): string {
  const amount = Number(value)
  return Number.isFinite(amount) ? formatINR(amount) : '—'
}

function PaymentTypeBadge({ type }: { type: PaymentType }) {
  const isReceipt = type === 'RECEIPT_FROM_CUSTOMER'
  return (
    <span
      className={
        isReceipt
          ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
      }
    >
      {isReceipt ? 'Receipt' : 'Vendor Payment'}
    </span>
  )
}

function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={
        status === 'CONFIRMED'
          ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
      }
    >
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
      <p className="text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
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

export function PaymentsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')
  const [type, setType] = useState<PaymentTypeFilter>('ALL')
  const [status, setStatus] = useState<PaymentStatusFilter>('ALL')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [paymentToCancel, setPaymentToCancel] = useState<Payment | null>(null)
  const [formInitialValues, setFormInitialValues] =
    useState<PaymentFormInitialValues | null>(null)
  const deferredSearch = useDeferredValue(search.trim())

  const paymentsQuery = useQuery({
    queryKey: [
      'payments',
      user?.id,
      deferredSearch,
      type,
      status,
      page,
      pageSize,
    ],
    queryFn: () =>
      listPayments({
        page,
        page_size: pageSize,
        ...(deferredSearch ? { search: deferredSearch } : {}),
        ...(type === 'ALL' ? {} : { payment_type: type }),
        ...(status === 'ALL' ? {} : { status }),
      }),
    enabled: isAuthorized,
  })

  const cancelMutation = useMutation({
    mutationFn: cancelPayment,
    onSuccess: async () => {
      await Promise.all(
        [
          'payments',
          'sales-invoices',
          'sales-invoice',
          'purchase-bills',
          'parties',
          'ledgers',
          'dashboard',
          'reports',
        ].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      )
      setPaymentToCancel(null)
      toast.success('Payment cancelled.')
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!isAuthorized) return null

  const payments = paymentsQuery.data?.results ?? []
  const pagination = paymentsQuery.data?.pagination

  function openPaymentForm(paymentType: PaymentType) {
    setFormInitialValues({ payment_type: paymentType })
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
            Payments
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
            Review customer receipts and vendor payments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
            onClick={() => openPaymentForm('RECEIPT_FROM_CUSTOMER')}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Receive Payment
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
            onClick={() => openPaymentForm('PAYMENT_TO_VENDOR')}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Pay Vendor
          </button>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A]">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-[#343942]">
          <div
            aria-label="Filter payments by type"
            className="flex flex-wrap gap-1"
            role="tablist"
          >
            {paymentTypeTabs.map((tab) => (
              <button
                aria-selected={type === tab.value}
                className={
                  type === tab.value
                    ? 'rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-900 dark:bg-[#2A2E35] dark:text-[#F3F4F6]'
                    : 'rounded-md px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]'
                }
                key={tab.value}
                onClick={() => {
                  setType(tab.value)
                  setPage(1)
                }}
                role="tab"
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative w-full sm:min-w-[220px] sm:flex-1">
              <span className="sr-only">Search payments</span>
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
                placeholder="Search reference, voucher or party"
                value={search}
              />
            </label>
            <label>
              <span className="sr-only">Filter payments by status</span>
              <select
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] sm:min-w-[155px] sm:w-auto"
                onChange={(event) => {
                  setStatus(event.target.value as PaymentStatusFilter)
                  setPage(1)
                }}
                value={status}
              >
                <option value="ALL">All statuses</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </label>
          </div>
        </div>

        {paymentsQuery.isLoading ? (
          <div
            aria-busy="true"
            className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#9CA3AF]"
          >
            <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
            Loading payments…
          </div>
        ) : paymentsQuery.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
              {parseApiError(paymentsQuery.error).message}
            </p>
            <button
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              onClick={() => void paymentsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : payments.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">
              No payments found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Adjust the search or filters, or record a payment.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1250px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-[#2A2E35] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Date &amp; voucher</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Party</th>
                  <th className="px-3 py-3">Linked bill / invoice</th>
                  <th className="px-3 py-3">Account</th>
                  <th className="px-3 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#343942]">
                {payments.map((payment) => (
                  <tr
                    className="text-slate-700 hover:bg-slate-50 dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                    key={payment.id}
                  >
                    <td className="px-4 py-3">
                      <p className="tabular-nums">{formatDate(payment.payment_date)}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                        {payment.voucher_no || '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <PaymentTypeBadge type={payment.payment_type} />
                    </td>
                    <td className="px-3 py-3">{payment.party_name}</td>
                    <td className="px-3 py-3">
                      {payment.sales_invoice ? (
                        <Link
                          className="font-medium tabular-nums text-slate-900 hover:underline dark:text-[#E5E7EB]"
                          to={`/sales/${payment.sales_invoice}`}
                        >
                          {payment.sales_invoice_no || 'Sales invoice'}
                        </Link>
                      ) : payment.purchase_bill ? (
                        <span className="tabular-nums">
                          Purchase bill #{payment.purchase_bill}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-[#9CA3AF]">
                          On Account
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">{payment.payment_ledger_name}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {payment.reference_no || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAmount(payment.amount)}
                    </td>
                    <td className="px-3 py-3">
                      <PaymentStatusBadge status={payment.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {payment.status === 'CONFIRMED' && (
                        <button
                          className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                          disabled={cancelMutation.isPending}
                          onClick={() => setPaymentToCancel(payment)}
                          type="button"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!paymentsQuery.isLoading && !paymentsQuery.isError && pagination && (
          <Pagination
            onChange={setPage}
            page={page}
            totalPages={pagination.total_pages}
          />
        )}
      </section>

      {paymentToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <section
            aria-labelledby="cancel-payment-title"
            aria-modal="true"
            className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
            role="dialog"
          >
            <h2
              className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="cancel-payment-title"
            >
              Cancel this payment?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9CA3AF]">
              This reverses the payment voucher and updates the linked bill or invoice.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
                disabled={cancelMutation.isPending}
                onClick={() => setPaymentToCancel(null)}
                type="button"
              >
                Keep payment
              </button>
              <button
                className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(paymentToCancel.id)}
                type="button"
              >
                {cancelMutation.isPending ? 'Cancelling…' : 'Cancel payment'}
              </button>
            </div>
          </section>
        </div>
      )}

      {formInitialValues && (
        <PaymentFormDrawer
          initialValues={formInitialValues}
          onClose={() => setFormInitialValues(null)}
        />
      )}
    </div>
  )
}

import type {
  SalesInvoice,
  SalesInvoiceStatus,
} from './salesApi'

export function InvoiceStatusBadge({
  status,
}: {
  status: SalesInvoiceStatus
}) {
  const tone =
    status === 'DRAFT'
      ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
      : status === 'CONFIRMED'
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
  const label =
    status === 'DRAFT'
      ? 'Draft'
      : status === 'CONFIRMED'
        ? 'Confirmed'
        : 'Cancelled'

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      {label}
    </span>
  )
}

export function InvoicePaymentBadge({
  status,
}: {
  status: SalesInvoice['payment_status']
}) {
  const tone =
    status === 'PAID'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : status === 'PARTIAL'
        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      {status === 'UNPAID' ? 'Unpaid' : status === 'PARTIAL' ? 'Partial' : 'Paid'}
    </span>
  )
}

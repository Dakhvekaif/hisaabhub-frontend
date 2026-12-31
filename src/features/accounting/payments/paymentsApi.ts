import { api, unwrapData, type ApiPagination, type ApiResponse } from '../../../lib/api'
import { listParties, type Party, type PartyType } from '../../parties/partiesApi'
import {
  listSalesInvoices,
  type SalesInvoice,
  type SalesInvoicePaymentStatus,
} from '../../billing/sales/salesApi'

export type PaymentType = 'RECEIPT_FROM_CUSTOMER' | 'PAYMENT_TO_VENDOR'
export type PaymentStatus = 'CONFIRMED' | 'CANCELLED'

export interface Payment {
  id: number
  payment_type: PaymentType
  party: number
  party_name: string
  sales_invoice: number | null
  sales_invoice_no: string
  purchase_bill: number | null
  payment_ledger: number
  payment_ledger_name: string
  amount: string
  payment_date: string
  reference_no: string
  notes: string
  status: PaymentStatus
  voucher: number | null
  voucher_no: string
  created_at: string
}

export interface PaymentPayload {
  payment_type: PaymentType
  party: number
  sales_invoice?: number
  purchase_bill?: number
  payment_ledger: number
  amount: string
  payment_date: string
  reference_no: string
  notes: string
}

export interface PaymentListParams {
  page: number
  page_size: number
  payment_type?: PaymentType
  status?: PaymentStatus
  search?: string
}

export interface PaymentListData {
  results: Payment[]
  pagination: ApiPagination
}

export interface PurchaseBillForPayment {
  id: number
  vendor: number
  vendor_name: string
  vendor_bill_no?: string
  grand_total: string
  paid_amount: string
  payment_status: SalesInvoicePaymentStatus
  status: 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
}

export interface PurchaseBillListData {
  results: PurchaseBillForPayment[]
  pagination: ApiPagination
}

export async function listPayments(
  params: PaymentListParams,
): Promise<PaymentListData> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/accounting/payments/',
    { params },
  )
  const results = unwrapData<Payment[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated payments response.')
  }
  return { results, pagination: response.pagination }
}

export async function createPayment(payload: PaymentPayload): Promise<Payment> {
  const response = await api.post<unknown>('/api/accounting/payments/', payload)
  return unwrapData<Payment>(response.data)
}

export async function cancelPayment(id: number): Promise<Payment> {
  const response = await api.post<unknown>(
    `/api/accounting/payments/${id}/cancel/`,
  )
  return unwrapData<Payment>(response.data)
}

async function getPaymentParties(
  partyTypes: readonly PartyType[],
  search: string,
): Promise<Party[]> {
  const pages = await Promise.all(
    partyTypes.map((party_type) =>
      listParties({
        page: 1,
        page_size: 100,
        party_type,
        is_active: true,
        ...(search ? { search } : {}),
      }),
    ),
  )
  return pages.flatMap((page) => page.results)
}

export function listPaymentParties(
  paymentType: PaymentType,
  search: string,
): Promise<Party[]> {
  return getPaymentParties(
    paymentType === 'RECEIPT_FROM_CUSTOMER'
      ? ['CUSTOMER', 'BOTH']
      : ['VENDOR', 'BOTH'],
    search,
  )
}

async function listAllSalesInvoicePages(
  customer: number,
  payment_status: SalesInvoicePaymentStatus,
): Promise<SalesInvoice[]> {
  const firstPage = await listSalesInvoices({
    page: 1,
    page_size: 100,
    status: 'CONFIRMED',
    payment_status,
    customer,
  })
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) =>
        listSalesInvoices({
          page: index + 2,
          page_size: 100,
          status: 'CONFIRMED',
          payment_status,
          customer,
        }),
    ),
  )
  return [
    ...firstPage.results,
    ...remainingPages.flatMap((page) => page.results),
  ]
}

export async function listOpenSalesInvoices(
  customer: number,
): Promise<SalesInvoice[]> {
  const [unpaid, partial] = await Promise.all([
    listAllSalesInvoicePages(customer, 'UNPAID'),
    listAllSalesInvoicePages(customer, 'PARTIAL'),
  ])
  return [...unpaid, ...partial].filter(
    (invoice) => invoice.status === 'CONFIRMED' && invoice.payment_status !== 'PAID',
  )
}

async function listPurchaseBillPage(
  vendor: number,
  payment_status: SalesInvoicePaymentStatus,
  page: number,
): Promise<PurchaseBillListData> {
  const response: ApiResponse<unknown> = await api.get<unknown>(
    '/api/billing/purchase-bills/',
    {
      params: {
        page,
        page_size: 100,
        status: 'CONFIRMED',
        payment_status,
        vendor,
      },
    },
  )
  const results = unwrapData<PurchaseBillForPayment[]>(response.data)
  if (!Array.isArray(results) || !response.pagination) {
    throw new Error('The API returned an invalid paginated purchase bills response.')
  }
  return { results, pagination: response.pagination }
}

async function listAllPurchaseBillPages(
  vendor: number,
  payment_status: SalesInvoicePaymentStatus,
): Promise<PurchaseBillForPayment[]> {
  const firstPage = await listPurchaseBillPage(vendor, payment_status, 1)
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) => listPurchaseBillPage(vendor, payment_status, index + 2),
    ),
  )
  return [
    ...firstPage.results,
    ...remainingPages.flatMap((page) => page.results),
  ]
}

export async function listOpenPurchaseBills(
  vendor: number,
): Promise<PurchaseBillForPayment[]> {
  const [unpaid, partial] = await Promise.all([
    listAllPurchaseBillPages(vendor, 'UNPAID'),
    listAllPurchaseBillPages(vendor, 'PARTIAL'),
  ])
  return [...unpaid, ...partial].filter(
    (bill) => bill.status === 'CONFIRMED' && bill.payment_status !== 'PAID',
  )
}

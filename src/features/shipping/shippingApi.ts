import type { QueryClient } from '@tanstack/react-query'
import { api, unwrapData } from '../../lib/api'
import type { SalesInvoice } from '../billing/sales/salesApi'
import { listSalesInvoices } from '../billing/sales/salesApi'

export const deliveryStatuses = ['PENDING', 'SHIPPED', 'DELIVERED'] as const
export type DeliveryStatus = (typeof deliveryStatuses)[number]

export interface Shipment {
  id: number
  invoice: number
  shipping_company: string
  tracking_number: string | null
  tracking_url: string | null
  dispatch_date: string | null
  delivery_status: DeliveryStatus
  recipient_name: string
  recipient_phone: string
  shipping_address: string
  created_at: string
  updated_at: string
}

export interface ShipmentPayload {
  shipping_company: string
  tracking_number?: string
  tracking_url?: string
  dispatch_date?: string
  delivery_status: DeliveryStatus
  recipient_name?: string
  recipient_phone?: string
  shipping_address?: string
}

export function getShipmentPayload(shipment: Shipment): ShipmentPayload {
  return {
    shipping_company: shipment.shipping_company,
    ...(shipment.tracking_number ? { tracking_number: shipment.tracking_number } : {}),
    ...(shipment.tracking_url ? { tracking_url: shipment.tracking_url } : {}),
    ...(shipment.dispatch_date ? { dispatch_date: shipment.dispatch_date } : {}),
    delivery_status: shipment.delivery_status,
    ...(shipment.recipient_name ? { recipient_name: shipment.recipient_name } : {}),
    ...(shipment.recipient_phone ? { recipient_phone: shipment.recipient_phone } : {}),
    ...(shipment.shipping_address
      ? { shipping_address: shipment.shipping_address }
      : {}),
  }
}

export function getSafeTrackingUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export async function saveInvoiceShipment(
  invoiceId: number,
  payload: ShipmentPayload,
): Promise<Shipment> {
  const response = await api.post<unknown>(
    `/api/billing/sales-invoices/${invoiceId}/shipment/`,
    payload,
  )
  return unwrapData<Shipment>(response.data)
}

export async function listShipmentInvoices(): Promise<SalesInvoice[]> {
  const firstPage = await listSalesInvoices({
    page: 1,
    page_size: 100,
    status: 'CONFIRMED',
  })
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.max(firstPage.pagination.total_pages - 1, 0) },
      (_, index) =>
        listSalesInvoices({
          page: index + 2,
          page_size: 100,
          status: 'CONFIRMED',
        }),
    ),
  )

  return [...firstPage.results, ...remainingPages.flatMap((page) => page.results)]
    .filter((invoice) => invoice.shipment !== null)
}

export async function invalidateShipmentQueries(
  queryClient: QueryClient,
  invoiceId: number,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoiceId] }),
    queryClient.invalidateQueries({ queryKey: ['sales-invoice'] }),
    queryClient.invalidateQueries({ queryKey: ['sales-invoices'] }),
    queryClient.invalidateQueries({ queryKey: ['shipments'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  ])
}

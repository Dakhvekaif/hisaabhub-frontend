import { api, unwrapData } from '../../lib/api'
import type { ModuleCode, PaginatedResponse, UserRole } from '../../types/api'

export interface CompanyUser {
  id: number | string
  username: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
  is_active: boolean
  allowed_modules: ModuleCode[]
  effective_modules: ModuleCode[]
}

export interface CompanyUserPayload {
  username?: string
  email?: string
  first_name?: string
  last_name?: string
  password?: string
  role?: UserRole
  is_active?: boolean
  allowed_modules?: ModuleCode[]
}

export type CompanyUserListResponse =
  | CompanyUser[]
  | PaginatedResponse<CompanyUser>

export interface InvoiceSettings {
  company: number | string | null
  company_name: string
  tagline: string
  logo: string | null
  address: string
  phone: string
  email: string
  gstin: string
  pan_number: string
  invoice_prefix: string
  next_invoice_number: number
  bank_name: string
  account_number: string
  ifsc_code: string
  upi_id: string
  terms_and_conditions: string
  footer_note: string
  authorized_signatory_image: string | null
}

export type InvoiceSettingsPayload = Omit<
  InvoiceSettings,
  'company' | 'logo' | 'authorized_signatory_image'
>

function unwrapResponse<T>(response: { data: unknown }): T {
  return unwrapData<T>(response.data)
}

export async function listUsers(): Promise<CompanyUserListResponse> {
  const response = await api.get<unknown>('/api/users/')
  return unwrapResponse<CompanyUserListResponse>(response)
}

export async function createUser(
  payload: CompanyUserPayload,
): Promise<CompanyUser> {
  const response = await api.post<unknown>('/api/users/', payload)
  return unwrapResponse<CompanyUser>(response)
}

export async function updateUser(
  id: CompanyUser['id'],
  payload: CompanyUserPayload,
): Promise<CompanyUser> {
  const response = await api.patch<unknown>(`/api/users/${id}/`, payload)
  return unwrapResponse<CompanyUser>(response)
}

export async function deleteUser(
  id: CompanyUser['id'],
): Promise<CompanyUser | void> {
  const response = await api.delete<unknown>(`/api/users/${id}/`)
  return unwrapResponse<CompanyUser | void>(response)
}

export async function getInvoiceSettings(): Promise<InvoiceSettings> {
  const response = await api.get<unknown>('/api/settings/invoice/')
  return unwrapResponse<InvoiceSettings>(response)
}

export async function updateInvoiceSettings(
  payload: InvoiceSettingsPayload,
): Promise<InvoiceSettings> {
  const response = await api.patch<unknown>(
    '/api/settings/invoice/',
    payload,
  )
  return unwrapResponse<InvoiceSettings>(response)
}

export async function uploadInvoiceSettingImage(
  field: 'logo' | 'authorized_signatory_image',
  file: File,
): Promise<InvoiceSettings> {
  const formData = new FormData()
  formData.append(field, file)
  const response = await api.patch<unknown>(
    '/api/settings/invoice/',
    formData,
  )
  return unwrapResponse<InvoiceSettings>(response)
}

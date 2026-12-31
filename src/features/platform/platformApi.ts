import type { AxiosResponse } from 'axios'
import { api, unwrapData } from '../../lib/api'
import type { ModuleCode, PaginatedResponse } from '../../types/api'

export interface PlatformCompany {
  id: number | string
  name: string
  slug: string
  email: string | null
  phone: string | null
  address: string | null
  logo: string | null
  is_gst_registered: boolean
  gstin: string | null
  pan_number: string | null
  state_code: string | null
  low_stock_alert_email: string | null
  enabled_modules: ModuleCode[]
  subscription_expires_at: string | null
  is_active: boolean
}

export interface CompanyAdminPayload {
  admin_username?: string
  admin_password?: string
  admin_email?: string
  admin_first_name?: string
  admin_last_name?: string
}

export type CompanyPayload = Partial<
  Omit<PlatformCompany, 'id' | 'logo' | 'is_active'>
> &
  CompanyAdminPayload

export interface InitialCompanyAdmin {
  username: string
}

export interface CompanyMutationResult extends PlatformCompany {
  initial_admin?: InitialCompanyAdmin | null
}

export interface CompanyListParams {
  is_active?: boolean
  is_gst_registered?: boolean
  search?: string
}

export type CompanyListResponse =
  | PlatformCompany[]
  | PaginatedResponse<PlatformCompany>

function unwrapResponse<T>(response: AxiosResponse<unknown>): T {
  return unwrapData<T>(response.data)
}

export async function listCompanies(
  params: CompanyListParams = {},
): Promise<CompanyListResponse> {
  const response = await api.get<unknown>('/api/platform/companies/', {
    params,
  })
  return unwrapResponse<CompanyListResponse>(response)
}

export async function createCompany(
  payload: CompanyPayload,
): Promise<CompanyMutationResult> {
  const response = await api.post<unknown>('/api/platform/companies/', payload)
  return unwrapResponse<CompanyMutationResult>(response)
}

export async function updateCompany(
  id: PlatformCompany['id'],
  payload: CompanyPayload,
): Promise<PlatformCompany> {
  const response = await api.patch<unknown>(
    `/api/platform/companies/${id}/`,
    payload,
  )
  return unwrapResponse<PlatformCompany>(response)
}

export async function uploadCompanyLogo(
  id: PlatformCompany['id'],
  file: File,
): Promise<PlatformCompany> {
  const formData = new FormData()
  formData.append('logo', file)
  const response = await api.patch<unknown>(
    `/api/platform/companies/${id}/`,
    formData,
  )
  return unwrapResponse<PlatformCompany>(response)
}

export async function activateCompany(
  id: PlatformCompany['id'],
): Promise<PlatformCompany> {
  const response = await api.post<unknown>(
    `/api/platform/companies/${id}/activate/`,
  )
  return unwrapResponse<PlatformCompany>(response)
}

export async function deactivateCompany(
  id: PlatformCompany['id'],
): Promise<PlatformCompany> {
  const response = await api.post<unknown>(
    `/api/platform/companies/${id}/deactivate/`,
  )
  return unwrapResponse<PlatformCompany>(response)
}

export async function softDeleteCompany(
  id: PlatformCompany['id'],
): Promise<PlatformCompany> {
  const response = await api.delete<unknown>(
    `/api/platform/companies/${id}/`,
  )
  return unwrapResponse<PlatformCompany>(response)
}

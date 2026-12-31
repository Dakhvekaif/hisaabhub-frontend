export type UserRole = 'ADMIN' | 'STAFF'
export type ModuleCode =
  | 'INVENTORY'
  | 'PARTIES'
  | 'BILLING'
  | 'SHIPPING'
  | 'ACCOUNTING'
  | 'REPORTS'

export interface CompanySummary {
  id: number | string
  name: string
  slug: string
  logo: string | null
  is_gst_registered: boolean
  gstin: string | null
  enabled_modules: ModuleCode[]
  subscription_expires_at: string | null
}

export interface AuthUser {
  id: number | string
  username: string
  email?: string
  first_name?: string
  last_name?: string
  role: UserRole
  is_superuser: boolean
  company: CompanySummary | null
  allowed_modules: ModuleCode[]
}

export interface ApiErrorEnvelope {
  success: false
  error: {
    code: string
    message: string
    details: unknown
  }
}

export interface ApiSuccessEnvelope<T> {
  success: true
  data: T
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

import axios, {
  type AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { ApiSuccessEnvelope } from '../types/api'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const ACCESS_TOKEN_KEY = 'access_token'
const REFRESH_TOKEN_KEY = 'refresh_token'
export const AUTH_NOTICE_KEY = 'hisaabhub-auth-notice'

export const api = axios.create({ baseURL })

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  if (/^https?:\/\//i.test(url) || !url.startsWith('/media/')) return url

  const apiOrigin = new URL(baseURL, window.location.origin).origin
  return `${apiOrigin}${url}`
}

export interface ApiPagination {
  count: number
  page: number
  page_size: number
  total_pages: number
  next: string | null
  previous: string | null
}

export type ApiResponse<T> = AxiosResponse<T> & {
  pagination?: ApiPagination
}

function isApiPagination(value: unknown): value is ApiPagination {
  return (
    typeof value === 'object' &&
    value !== null &&
    'count' in value &&
    typeof value.count === 'number' &&
    'page' in value &&
    typeof value.page === 'number' &&
    'page_size' in value &&
    typeof value.page_size === 'number' &&
    'total_pages' in value &&
    typeof value.total_pages === 'number' &&
    'next' in value &&
    (typeof value.next === 'string' || value.next === null) &&
    'previous' in value &&
    (typeof value.previous === 'string' || value.previous === null)
  )
}

function isApiSuccessEnvelope(
  value: unknown,
): value is ApiSuccessEnvelope<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    value.success === true &&
    'data' in value
  )
}

export function unwrapData<T>(value: unknown): T {
  return (isApiSuccessEnvelope(value) ? value.data : value) as T
}

export const unwrapApiData = unwrapData

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

let refreshRequest: Promise<string> | null = null

function clearSession(notice?: string) {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  if (notice) {
    sessionStorage.setItem(AUTH_NOTICE_KEY, notice)
  }
  if (window.location.pathname !== '/login') {
    window.location.assign('/login')
  } else if (notice) {
    window.location.reload()
  }
}

function getTenantAccessMessage(error: unknown): string | undefined {
  if (!axios.isAxiosError(error) || error.response?.status !== 403) {
    return undefined
  }

  const responseData: unknown = error.response.data
  if (
    typeof responseData !== 'object' ||
    responseData === null ||
    !('error' in responseData) ||
    typeof responseData.error !== 'object' ||
    responseData.error === null ||
    !('code' in responseData.error) ||
    (responseData.error.code !== 'COMPANY_INACTIVE' &&
      responseData.error.code !== 'SUBSCRIPTION_EXPIRED')
  ) {
    return undefined
  }

  if (
    'message' in responseData.error &&
    typeof responseData.error.message === 'string'
  ) {
    return responseData.error.message
  }

  return 'Your company access is unavailable. Please contact your administrator.'
}

function handleTenantAccessError(error: unknown): boolean {
  const message = getTenantAccessMessage(error)
  if (!message) return false
  clearSession(message)
  return true
}

api.interceptors.request.use((config) => {
  const isAuthTokenRequest =
    config.url?.includes('/api/auth/login/') ||
    config.url?.includes('/api/auth/refresh/')

  if (isAuthTokenRequest) {
    config.headers.delete('Authorization')
    return config
  }

  const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY)
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`)
  }
  return config
})

api.interceptors.response.use(
  (response) => {
    const responseData: unknown = response.data
    if (
      isApiSuccessEnvelope(responseData) &&
      'pagination' in responseData &&
      isApiPagination(responseData.pagination)
    ) {
      const apiResponse = response as ApiResponse<unknown>
      apiResponse.pagination = responseData.pagination
    }
    response.data = unwrapApiData(responseData)
    return response
  },
  async (error: AxiosError) => {
    if (handleTenantAccessError(error)) {
      return Promise.reject(error)
    }

    const requestUrl = error.config?.url ?? ''
    if (
      requestUrl.includes('/api/auth/login/') ||
      requestUrl.includes('/api/auth/refresh/')
    ) {
      return Promise.reject(error)
    }

    const request = error.config as RetryableRequestConfig | undefined
    if (error.response?.status !== 401 || !request || request._retry) {
      return Promise.reject(error)
    }

    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    if (!refreshToken) {
      clearSession()
      return Promise.reject(error)
    }

    request._retry = true
    try {
      if (!refreshRequest) {
        refreshRequest = axios
          .post<unknown>(
            `${baseURL}/api/auth/refresh/`,
            { refresh: refreshToken },
          )
          .then(({ data }) => {
            const tokenResponse = unwrapData<unknown>(data)
            if (
              typeof tokenResponse !== 'object' ||
              tokenResponse === null ||
              !('access' in tokenResponse) ||
              typeof tokenResponse.access !== 'string' ||
              tokenResponse.access.trim().length === 0
            ) {
              throw new Error('Refresh response did not contain a valid access token.')
            }

            localStorage.setItem(ACCESS_TOKEN_KEY, tokenResponse.access)
            if (
              'refresh' in tokenResponse &&
              typeof tokenResponse.refresh === 'string' &&
              tokenResponse.refresh.trim().length > 0
            ) {
              localStorage.setItem(REFRESH_TOKEN_KEY, tokenResponse.refresh)
            }
            return tokenResponse.access
          })
          .finally(() => {
            refreshRequest = null
          })
      }

      const accessToken = await refreshRequest
      request.headers.set('Authorization', `Bearer ${accessToken}`)
      return api(request)
    } catch (refreshError) {
      if (!handleTenantAccessError(refreshError)) {
        clearSession()
      }
      return Promise.reject(refreshError)
    }
  },
)

export { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY }

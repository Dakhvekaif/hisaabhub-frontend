import {
  ACCESS_TOKEN_KEY,
  api,
  REFRESH_TOKEN_KEY,
  unwrapApiData,
} from '../../lib/api'
import type { AuthUser } from '../../types/api'

export interface LoginCredentials {
  username: string
  password: string
}

export interface AuthTokens {
  access: string
  refresh?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export async function login(credentials: LoginCredentials): Promise<AuthTokens> {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)

  const response = await api.post<unknown>('/api/auth/login/', credentials)
  const tokenData = unwrapApiData<unknown>(response.data)

  if (!isRecord(tokenData)) {
    throw new Error('Login response did not contain a valid access token.')
  }

  const access = tokenData.access
  if (typeof access !== 'string' || access.trim().length === 0) {
    throw new Error('Login response did not contain a valid access token.')
  }

  const refresh = tokenData.refresh
  return {
    access,
    ...(typeof refresh === 'string' && refresh.trim().length > 0
      ? { refresh }
      : {}),
  }
}

export async function getMe(accessToken?: string): Promise<AuthUser> {
  const config = accessToken
    ? { headers: { Authorization: `Bearer ${accessToken}` } }
    : undefined
  const response = await api.get<AuthUser>('/api/auth/me/', config)
  return response.data
}

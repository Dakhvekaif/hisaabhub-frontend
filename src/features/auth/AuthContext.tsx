import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
} from '../../lib/api'
import * as authApi from './authApi'
import type { AuthUser } from '../../types/api'

interface AuthContextValue {
  user: AuthUser | null
  isAuthenticated: boolean
  isAdmin: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  refreshUser: () => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function normalizeAuthUser(user: AuthUser): AuthUser {
  if (
    user.role === 'ADMIN' &&
    user.is_superuser === false &&
    user.company !== null &&
    (!Array.isArray(user.allowed_modules) || user.allowed_modules.length === 0) &&
    Array.isArray(user.company.enabled_modules)
  ) {
    return { ...user, allowed_modules: user.company.enabled_modules }
  }
  return user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!user) {
      document.title = 'Hisaab Hub'
    } else if (user.is_superuser) {
      document.title = 'Hisaab Hub · Platform'
    } else {
      // TODO(revert-tenant-branding): document.title = user.company?.name
      // TODO(revert-tenant-branding):   ? `${user.company.name} · Hisaab Hub`
      // TODO(revert-tenant-branding):   : 'Hisaab Hub'
      document.title = 'Hisaab Hub'
    }
  }, [user])

  useEffect(() => {
    let active = true
    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY)

    if (!accessToken) {
      setIsLoading(false)
      return () => {
        active = false
      }
    }

    authApi
      .getMe()
      .then((currentUser) => {
        if (active) setUser(normalizeAuthUser(currentUser))
      })
      .catch(() => {
        localStorage.removeItem(ACCESS_TOKEN_KEY)
        localStorage.removeItem(REFRESH_TOKEN_KEY)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    setUser(null)
    const tokens = await authApi.login({ username, password })
    localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access)
    if (tokens.refresh) {
      localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh)
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }

    try {
      const currentUser = await authApi.getMe(tokens.access)
      setUser(normalizeAuthUser(currentUser))
    } catch (error) {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
      throw error
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    const currentUser = await authApi.getMe()
    setUser(normalizeAuthUser(currentUser))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isAdmin: user?.role === 'ADMIN',
      isLoading,
      login,
      refreshUser,
      logout,
    }),
    [user, isLoading, login, refreshUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

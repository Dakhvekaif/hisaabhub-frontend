import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { LockKeyhole, Moon, Sun } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from './AuthContext'
import { parseApiError } from '../../lib/format'
import { useTheme } from '../../app/ThemeContext'
import { AUTH_NOTICE_KEY } from '../../lib/api'
import { AppFooter } from '../../components/layout/AppFooter'

const loginSchema = z.object({
  username: z.string().min(1, 'Enter your username.'),
  password: z.string().min(1, 'Enter your password.'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const { login, isAuthenticated } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [apiError, setApiError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  })

  useEffect(() => {
    const notice = sessionStorage.getItem(AUTH_NOTICE_KEY)
    if (notice) {
      setAuthNotice(notice)
      sessionStorage.removeItem(AUTH_NOTICE_KEY)
    }
  }, [])

  const onSubmit = handleSubmit(async ({ username, password }) => {
    setApiError('')
    try {
      await login(username, password)
      navigate('/', { replace: true })
    } catch (error) {
      setApiError(parseApiError(error).message)
    }
  })

  if (isAuthenticated) return <Navigate to="/" replace />

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-50 px-4 py-6 dark:bg-[#191B1F]">
      <button
        aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        className="absolute right-5 top-5 rounded-md border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
        onClick={toggleTheme}
        title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        type="button"
      >
        {theme === 'light' ? <Moon aria-hidden="true" size={17} /> : <Sun aria-hidden="true" size={17} />}
      </button>
      <div className="flex flex-1 items-center justify-center py-12">
        <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 dark:border-[#343942] dark:bg-[#22252A]">
          <div className="mb-7 text-center">
            <div className="mx-auto flex h-24 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 shadow-sm dark:border-[#343942]">
              <img
                alt="Hisaab Hub"
                className="max-h-16 max-w-full object-contain"
                src="/hisaabhub.jpg"
              />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700 dark:text-[#E5E7EB]">
              Inventory, Billing &amp; Accounting
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
              Sign in to your Hisaab Hub workspace
            </p>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">Welcome back</h1>

          <form className="mt-7 space-y-5" onSubmit={onSubmit}>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#9CA3AF]" htmlFor="username">
                Username
              </label>
              <input
                autoComplete="username"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]"
                id="username"
                {...register('username')}
              />
              {errors.username && <p className="mt-1 text-sm text-rose-700 dark:text-[#FCA5A5]">{errors.username.message}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#9CA3AF]" htmlFor="password">
                Password
              </label>
              <input
                autoComplete="current-password"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA] dark:focus:ring-[#343942]"
                id="password"
                type="password"
                {...register('password')}
              />
              {errors.password && <p className="mt-1 text-sm text-rose-700 dark:text-[#FCA5A5]">{errors.password.message}</p>}
            </div>

            {apiError && (
              <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#FCA5A5]" role="alert">
                {apiError}
              </p>
            )}

            {authNotice && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-amber-200" role="alert">
                {authNotice}
              </p>
            )}

            <button
              className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB]"
              disabled={isSubmitting}
              type="submit"
            >
              <LockKeyhole aria-hidden="true" size={16} />
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
      <AppFooter className="mt-auto pb-2" />
    </main>
  )
}

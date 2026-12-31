import { Component, type ErrorInfo, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider } from '../features/auth/AuthContext'
import { ThemeProvider, useTheme } from './ThemeContext'

interface ErrorBoundaryState {
  error: Error | null
}

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Unhandled application render error', error, errorInfo)
  }

  render() {
    if (this.state.error) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-[#191B1F]">
          <section
            aria-labelledby="render-error-heading"
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 dark:border-[#343942] dark:bg-[#22252A] sm:p-8"
            role="alert"
          >
            <h1
              className="text-lg font-semibold text-slate-900 dark:text-[#E5E7EB]"
              id="render-error-heading"
            >
              This page couldn’t be displayed
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-[#9CA3AF]">
              An unexpected error prevented the page from loading. Reload the
              page to try again.
            </p>
            <button
              className="mt-5 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              onClick={() => window.location.reload()}
              type="button"
            >
              Reload page
            </button>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function ThemedToaster() {
  const { theme } = useTheme()
  return <Toaster position="top-right" richColors theme={theme} />
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {children}
          <ThemedToaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}

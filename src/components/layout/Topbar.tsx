import { CalendarDays, CircleAlert, Moon, Plus, Sun } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from '../../app/ThemeContext'

interface TopbarProps {
  title: string
  description: string
}

export function Topbar({ title, description }: TopbarProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isPlatformPage = pathname.startsWith('/platform/')
  const isPurchasePage = pathname === '/purchases' || pathname.startsWith('/purchases/')
  const isVouchersPage = pathname === '/books/vouchers'
  const { theme, toggleTheme } = useTheme()
  const today = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date())

  return (
    <header className="flex min-h-[74px] flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3 dark:border-[#343942] dark:bg-[#22252A] sm:px-7">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">{title}</h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">{description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!isPlatformPage && !isVouchersPage && (
          <button
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
            onClick={() => navigate('/inventory/stock-units')}
            type="button"
          >
            <CircleAlert aria-hidden="true" size={15} />
            Low-Stock Alert
          </button>
        )}
        <button
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="rounded-md border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          type="button"
        >
          {theme === 'light' ? <Moon aria-hidden="true" size={16} /> : <Sun aria-hidden="true" size={16} />}
        </button>
        <div className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF]">
          <CalendarDays aria-hidden="true" size={15} />
          Today: {today}
        </div>
        {!isPlatformPage && (
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB]"
            onClick={() => navigate(isPurchasePage ? '/purchases/new' : '/sales/new')}
            type="button"
          >
            <Plus aria-hidden="true" size={15} />
            {isPurchasePage ? 'New Purchase Bill' : 'New Invoice'}
          </button>
        )}
      </div>
    </header>
  )
}

import { CalendarDays, CircleAlert, Menu, Moon, Plus, Sun } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from '../../app/ThemeContext'
import { useLowStockReport } from '../../features/reports/useLowStockReport'

interface TopbarProps {
  title: string
  description: string
  onMenuClick: () => void
}

export function Topbar({ title, description, onMenuClick }: TopbarProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isPlatformPage = pathname.startsWith('/platform/')
  const isPurchasePage = pathname === '/purchases' || pathname.startsWith('/purchases/')
  const isVouchersPage = pathname === '/books/vouchers'
  const { theme, toggleTheme } = useTheme()
  const lowStockQuery = useLowStockReport()
  const lowStockCount = lowStockQuery.data?.count
  const today = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date())

  return (
    <header className="flex min-h-[74px] flex-nowrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3 dark:border-[#343942] dark:bg-[#22252A] sm:gap-4 sm:px-7">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          aria-label="Open navigation menu"
          className="inline-flex h-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35] lg:hidden"
          onClick={onMenuClick}
          type="button"
        >
          <Menu aria-hidden="true" size={18} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate whitespace-nowrap text-lg font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">{title}</h1>
          <p className="mt-0.5 hidden truncate text-xs text-slate-500 dark:text-[#9CA3AF] sm:block">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {!isPlatformPage && !isVouchersPage && (
          <button
            aria-label={typeof lowStockCount === 'number' ? `Low-stock alert: ${lowStockCount} items` : 'Low-stock alert'}
            className="inline-flex h-9 min-h-9 min-w-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35] sm:px-3"
            onClick={() => navigate('/inventory/stock-units')}
            type="button"
          >
            <CircleAlert aria-hidden="true" size={15} />
            <span className="hidden md:inline">Low-Stock Alert</span>
            {typeof lowStockCount === 'number' && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                {lowStockCount}
              </span>
            )}
          </button>
        )}
        <button
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="inline-flex h-9 min-h-9 min-w-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35]"
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          type="button"
        >
          {theme === 'light' ? <Moon aria-hidden="true" size={16} /> : <Sun aria-hidden="true" size={16} />}
        </button>
        <div className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-[#343942] dark:bg-[#22252A] dark:text-[#9CA3AF] md:inline-flex">
          <CalendarDays aria-hidden="true" size={15} />
          Today: {today}
        </div>
        {!isPlatformPage && (
          <button
            className="inline-flex h-9 min-h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md bg-slate-900 px-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB] sm:gap-2 sm:px-3"
            onClick={() => navigate(isPurchasePage ? '/purchases/new' : '/sales/new')}
            type="button"
          >
            <Plus aria-hidden="true" size={15} />
            <span className="sm:hidden">{isPurchasePage ? 'Bill' : 'Invoice'}</span>
            <span className="hidden sm:inline">{isPurchasePage ? 'New Purchase Bill' : 'New Invoice'}</span>
          </button>
        )}
      </div>
    </header>
  )
}

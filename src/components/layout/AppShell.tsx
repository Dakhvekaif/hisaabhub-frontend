import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { AppFooter } from './AppFooter'

const pageTitles: Record<string, { title: string; description: string }> = {
  '/platform/companies': {
    title: 'Hisaab Hub Platform',
    description: 'Manage customer companies',
  },
  '/': { title: 'Dashboard', description: 'Overview of your business' },
  '/sales': { title: 'Sales Invoices', description: 'Create and manage customer invoices' },
  '/purchases': { title: 'Purchase Bills', description: 'Record and review vendor bills' },
  '/parties': { title: 'Parties', description: 'Customers and vendors' },
  '/inventory/products': { title: 'Products', description: 'Manage your product catalogue' },
  '/inventory/stock-units': { title: 'Stock Units', description: 'Track stock across warehouses' },
  '/shipping': {
    title: 'Shipments',
    description: 'Track dispatch and delivery for confirmed sales invoices',
  },
  '/money/payments': { title: 'Payments', description: 'Payments received and made' },
  '/money/expenses': { title: 'Expenses', description: 'Track business expenses' },
  '/money/contra': { title: 'Cash & Bank Transfer', description: 'Move funds between accounts' },
  '/reports': { title: 'Reports', description: 'Financial and operational reporting' },
  '/books/ledgers': { title: 'Ledgers & Statements', description: 'Accounts and statements' },
  '/books/vouchers': {
    title: 'Vouchers',
    description: 'Read-only accounting day book of all posted entries',
  },
  '/settings': { title: 'Settings', description: 'Manage your workspace' },
}

export function AppShell() {
  const { pathname } = useLocation()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const normalizedPathname = pathname.replace(/\/+$/, '') || '/'
  const page =
    pageTitles[normalizedPathname] ??
    (normalizedPathname.startsWith('/sales/')
      ? { title: 'Sales Invoices', description: 'Review and manage a customer invoice' }
      : normalizedPathname === '/purchases/new'
        ? { title: 'New Purchase Bill', description: 'Record a bill from a vendor' }
        : normalizedPathname.endsWith('/edit') &&
            normalizedPathname.startsWith('/purchases/')
          ? { title: 'Edit Purchase Bill', description: 'Update a draft vendor bill' }
          : normalizedPathname.startsWith('/purchases/')
            ? { title: 'Purchase Bill', description: 'Review a vendor bill' }
      : { title: 'Page not found', description: 'The requested page could not be found' })

  useEffect(() => {
    setMobileSidebarOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileSidebarOpen) return

    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileSidebarOpen(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [mobileSidebarOpen])

  return (
    <div className="flex min-h-screen min-w-0 bg-slate-50 dark:bg-[#191B1F]">
      <Sidebar className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:h-screen lg:sticky lg:top-0" />
      <div
        aria-hidden={!mobileSidebarOpen}
        className={`fixed inset-0 z-50 lg:hidden ${mobileSidebarOpen ? '' : 'pointer-events-none'}`}
        inert={!mobileSidebarOpen}
      >
        <button
          aria-label="Close navigation menu"
          className={`absolute inset-0 z-0 bg-black/50 transition-opacity duration-200 ${
            mobileSidebarOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileSidebarOpen(false)}
          tabIndex={mobileSidebarOpen ? 0 : -1}
          type="button"
        />
        <Sidebar
          className={`fixed inset-y-0 left-0 z-50 max-w-[85vw] transition-transform duration-200 ease-out ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          mobile
          onClose={() => setMobileSidebarOpen(false)}
        />
      </div>
      <div className="min-w-0 flex-1 flex flex-col overflow-x-hidden">
        <Topbar
          description={page.description}
          onMenuClick={() => setMobileSidebarOpen(true)}
          title={page.title}
        />
        <main className="min-w-0 flex-1 p-5 sm:p-7">
          <Outlet />
        </main>
        <AppFooter />
      </div>
    </div>
  )
}

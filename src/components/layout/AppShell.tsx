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

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-[#191B1F]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={page.title} description={page.description} />
        <main className="flex-1 p-5 sm:p-7">
          <Outlet />
        </main>
        <AppFooter className="px-4 pb-4" />
      </div>
    </div>
  )
}

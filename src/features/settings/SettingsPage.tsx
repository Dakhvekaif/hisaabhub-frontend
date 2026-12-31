import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { InvoiceSettingsTab } from './InvoiceSettingsTab'
import { UsersTab } from './UsersTab'

type SettingsTab = 'invoice' | 'users'

export function SettingsPage() {
  const { user } = useAuth()
  const isCompanyAdmin = Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.role === 'ADMIN',
  )
  const [activeTab, setActiveTab] = useState<SettingsTab>('invoice')

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">
          Manage invoice details and company team access.
        </p>
      </header>

      <div className="border-b border-slate-200 dark:border-[#343942]">
        <nav aria-label="Settings sections" className="-mb-px flex gap-6">
          <button
            aria-current={activeTab === 'invoice' ? 'page' : undefined}
            className={
              activeTab === 'invoice'
                ? 'border-b-2 border-slate-900 px-1 pb-3 text-sm font-medium text-slate-900 dark:border-[#60A5FA] dark:text-[#E5E7EB]'
                : 'border-b-2 border-transparent px-1 pb-3 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]'
            }
            onClick={() => setActiveTab('invoice')}
            type="button"
          >
            Invoice settings
          </button>
          {isCompanyAdmin && (
            <button
              aria-current={activeTab === 'users' ? 'page' : undefined}
              className={
                activeTab === 'users'
                  ? 'border-b-2 border-slate-900 px-1 pb-3 text-sm font-medium text-slate-900 dark:border-[#60A5FA] dark:text-[#E5E7EB]'
                  : 'border-b-2 border-transparent px-1 pb-3 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-[#E5E7EB]'
              }
              onClick={() => setActiveTab('users')}
              type="button"
            >
              Users
            </button>
          )}
        </nav>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A] sm:p-6">
        {activeTab === 'users' && isCompanyAdmin ? (
          <UsersTab />
        ) : (
          <InvoiceSettingsTab />
        )}
      </div>
    </div>
  )
}

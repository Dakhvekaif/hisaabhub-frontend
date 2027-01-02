// TODO(revert-tenant-branding): import { useEffect, useState } from 'react'
// TODO(revert-tenant-branding): import { Boxes } from 'lucide-react'
import {
  Building2,
  X,
  LayoutDashboard,
  LogOut,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '../../lib/cn'
// TODO(revert-tenant-branding): import { resolveMediaUrl } from '../../lib/api'
import {
  hasModuleAccess,
  isCompanyAdmin,
  moduleRegistry,
} from '../../lib/modules'
import type { ModuleCode } from '../../types/api'
import { useAuth } from '../../features/auth/AuthContext'

interface SidebarLink {
  label: string
  to: string
  icon: LucideIcon
  adminOnly?: boolean
  module?: ModuleCode
}

interface SidebarSection {
  title: string
  links: SidebarLink[]
}

interface SidebarProps {
  className?: string
  mobile?: boolean
  onClose?: () => void
}

const operationsLinks = Object.values(moduleRegistry)
  .flatMap(({ navigation }) => navigation)
  .filter((item) => item.group === 'Operations')
  .map(({ path, label, icon, module, adminOnly }) => ({
    label,
    to: path,
    icon,
    module,
    adminOnly,
  }))
const moneyLinks = Object.values(moduleRegistry)
  .flatMap(({ navigation }) => navigation)
  .filter((item) => item.group === 'Money')
  .map(({ path, label, icon, module, adminOnly }) => ({
    label,
    to: path,
    icon,
    module,
    adminOnly,
  }))
const booksAndReportsLinks = Object.values(moduleRegistry)
  .flatMap(({ navigation }) => navigation)
  .filter((item) => item.group === 'Books & Reports')
  .map(({ path, label, icon, module, adminOnly }) => ({
    label,
    to: path,
    icon,
    module,
    adminOnly,
  }))
const inventoryLinks = moduleRegistry.INVENTORY.navigation.map(
  ({ path, label, icon, module, adminOnly }) => ({
    label,
    to: path,
    icon,
    module,
    adminOnly,
  }))

const sections: SidebarSection[] = [
  { title: 'Overview', links: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard }] },
  {
    title: 'Operations',
    links: operationsLinks,
  },
  {
    title: 'Inventory',
    links: inventoryLinks,
  },
  {
    title: 'Money',
    links: moneyLinks,
  },
  {
    title: 'Books & Reports',
    links: booksAndReportsLinks,
  },
  { title: 'System', links: [{ label: 'Settings', to: '/settings', icon: Settings, adminOnly: true }] },
]

const platformSections: SidebarSection[] = [
  {
    title: 'Platform',
    links: [{ label: 'Companies', to: '/platform/companies', icon: Building2 }],
  },
]

export function Sidebar({ className = '', mobile = false, onClose }: SidebarProps) {
  const { user, logout } = useAuth()
  // TODO(revert-tenant-branding): const [companyLogoFailed, setCompanyLogoFailed] = useState(false)
  const isPlatformAdmin =
    user?.is_superuser === true && user.company === null
  const visibleSections = isPlatformAdmin ? platformSections : sections
  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name ?? ''}`.trim()
    : user?.username ?? 'Team member'

  // TODO(revert-tenant-branding): useEffect(() => {
  // TODO(revert-tenant-branding):   setCompanyLogoFailed(false)
  // TODO(revert-tenant-branding): }, [user?.company?.logo])

  return (
    <aside
      className={`flex h-full w-full min-w-0 flex-col border-r border-slate-200 bg-white dark:border-[#343942] dark:bg-[#22252A] ${className}`}
    >
      <div className="flex h-[74px] shrink-0 items-center gap-3 border-b border-slate-200 px-5 dark:border-[#343942]">
        {/* TODO(revert-tenant-branding): restore tenant company logo, fallback, and uploaded logo handling. */}
        {/*
        {user?.company?.logo && !companyLogoFailed ? (
          <img
            alt=""
            className="size-9 rounded-lg border border-slate-200 bg-white object-contain dark:border-[#343942]"
            onError={() => setCompanyLogoFailed(true)}
            src={resolveMediaUrl(user.company.logo)}
          />
        ) : isPlatformAdmin ? (
          <img
            alt=""
            className="size-10 rounded-lg border border-slate-200 bg-white object-contain p-1 dark:border-[#343942]"
            src="/hisaabhub.jpg"
          />
        ) : (
          <div className="flex size-9 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-[#2A2E35]">
            <Boxes aria-hidden="true" size={20} />
          </div>
        )}
        */}
        <img
          alt="Hisaab Hub"
          className="size-10 rounded-lg border border-slate-200 bg-white object-contain p-1 dark:border-[#343942]"
          src="/hisaabhub.jpg"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#E5E7EB]">
            {/* TODO(revert-tenant-branding): {isPlatformAdmin ? 'Platform Admin' : user?.company?.name ?? 'Hisaab Hub'} */}
            {isPlatformAdmin ? 'Hisaab Hub Platform' : 'Hisaab Hub'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            {isPlatformAdmin ? 'Hisaab Hub Platform' : 'Inventory & Accounts'}
          </p>
        </div>
        {mobile && (
          <button
            aria-label="Close navigation menu"
            className="ml-auto inline-flex h-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35] dark:hover:text-[#E5E7EB]"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        )}
      </div>

      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 py-5">
        {visibleSections.map((section) => {
          const visibleLinks = section.links.filter(
            (link) =>
              (!link.adminOnly || isCompanyAdmin(user)) &&
              (!link.module || hasModuleAccess(user, link.module)),
          )
          if (visibleLinks.length === 0) return null

          return (
            <section key={section.title}>
              <h2 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF]">
                {section.title}
              </h2>
              <div className="space-y-0.5">
                {visibleLinks.map(({ label, to, icon: Icon }) => (
                  <NavLink
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35] dark:hover:text-[#E5E7EB]',
                        isActive && 'bg-slate-100 text-slate-900 dark:bg-[#2A2E35] dark:text-[#F3F4F6]',
                      )
                    }
                    end={to === '/'}
                    key={to}
                    onClick={mobile ? onClose : undefined}
                    to={to}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-slate-900 dark:bg-[#60A5FA]" />}
                        <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
                        <span>{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </section>
          )
        })}
      </nav>

      <div className="shrink-0 border-t border-slate-200 p-4 dark:border-[#343942]">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700 dark:bg-[#2A2E35] dark:text-[#E5E7EB]">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-[#E5E7EB]">{displayName}</p>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">{user?.role ?? 'User'}</p>
          </div>
          <button
            aria-label="Log out"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:bg-[#2A2E35] dark:hover:text-[#E5E7EB]"
            onClick={logout}
            title="Log out"
            type="button"
          >
            <LogOut aria-hidden="true" size={17} />
          </button>
        </div>
      </div>
    </aside>
  )
}

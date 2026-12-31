import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { getLowStockReport } from './lowStockApi'

export function useLowStockReport() {
  const { user } = useAuth()
  const inventoryEnabled = Boolean(
    user &&
      !user.is_superuser &&
      user.company !== null &&
      user.company.enabled_modules.includes('INVENTORY') &&
      (user.role === 'ADMIN' || user.allowed_modules.includes('INVENTORY')),
  )

  return useQuery({
    queryKey: ['low-stock-report', user?.id],
    queryFn: getLowStockReport,
    enabled: inventoryEnabled,
  })
}

import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthContext'
import { hasModuleAccess, isCompanyAdmin } from '../../lib/modules'
import { getAccountingDropdowns } from './accountingApi'

export function useAccountingDropdowns() {
  const { user } = useAuth()
  const isAuthorized =
    isCompanyAdmin(user) && hasModuleAccess(user, 'ACCOUNTING')

  return useQuery({
    queryKey: ['accounting-dropdowns'],
    queryFn: getAccountingDropdowns,
    enabled: isAuthorized,
    staleTime: 60_000,
  })
}

import axios from 'axios'
import type { ApiErrorEnvelope } from '../types/api'

export interface ParsedApiError {
  code: string
  message: string
  details: unknown
}

const friendlyErrorMessages: Record<string, string> = {
  NO_COMPANY_ASSIGNED: 'No company is assigned to this account. Contact your platform administrator.',
  COMPANY_INACTIVE: 'This company account is inactive. Contact your platform administrator.',
  SUBSCRIPTION_EXPIRED: 'This company subscription has expired. Contact your administrator.',
  MODULE_DISABLED: 'This feature is not enabled for your company.',
  MODULE_ACCESS_DENIED: 'You do not have access to this feature.',
  TENANT_MISMATCH: 'This item does not belong to your company.',
  PRIVILEGE_ESCALATION_BLOCKED: 'You do not have permission to perform this action.',
  ADMIN_ONLY_MODULE: 'Only a company administrator can access this feature.',
  LAST_ACTIVE_ADMIN: 'The last active company administrator cannot be removed.',
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
})

export function formatINR(amount: number): string {
  return inrFormatter.format(amount)
}

export interface NetGstPresentation {
  label: string
  formattedAmount: string
  badge: string | null
  helperText: string | null
  isCredit: boolean
}

export function getNetGstPresentation(
  rawAmount: string | number | null | undefined,
): NetGstPresentation {
  const parsedAmount =
    typeof rawAmount === 'number' ? rawAmount : Number(rawAmount)
  const amount = Number.isFinite(parsedAmount) ? parsedAmount : 0

  if (amount < 0) {
    return {
      label: 'Net GST Credit (Receivable)',
      formattedAmount: formatINR(Math.abs(amount)),
      badge: 'Less · Input Credit',
      helperText: 'Excess Input GST credit reduces total liabilities.',
      isCredit: true,
    }
  }

  if (amount > 0) {
    return {
      label: 'Net GST Payable',
      formattedAmount: formatINR(amount),
      badge: 'Payable',
      helperText: 'Output GST exceeding Input GST credit.',
      isCredit: false,
    }
  }

  return {
    label: 'Net GST Payable',
    formattedAmount: formatINR(0),
    badge: null,
    helperText: null,
    isCredit: false,
  }
}

export function formatDate(dateStr: string): string {
  const date = new Date(`${dateStr.slice(0, 10)}T00:00:00+05:30`)
  if (Number.isNaN(date.getTime())) return dateStr

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export function parseApiError(err: unknown): ParsedApiError {
  if (axios.isAxiosError<ApiErrorEnvelope>(err)) {
    const responseData: unknown = err.response?.data
    if (
      typeof responseData === 'object' &&
      responseData !== null &&
      'error' in responseData &&
      typeof responseData.error === 'object' &&
      responseData.error !== null &&
      'code' in responseData.error &&
      typeof responseData.error.code === 'string'
    ) {
      const { code } = responseData.error
      const message =
        friendlyErrorMessages[code] ??
        ('message' in responseData.error &&
        typeof responseData.error.message === 'string'
          ? responseData.error.message
          : err.message)
      const details =
        'details' in responseData.error ? responseData.error.details : null
      return { code, message, details }
    }
    return {
      code: err.code ?? 'REQUEST_FAILED',
      message: err.message || 'Something went wrong. Please try again.',
      details: responseData ?? null,
    }
  }
  if (err instanceof Error) {
    return { code: 'UNKNOWN_ERROR', message: err.message, details: null }
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: 'Something went wrong. Please try again.',
    details: null,
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

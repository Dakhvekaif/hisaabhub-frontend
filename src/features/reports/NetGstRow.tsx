import { getNetGstPresentation } from '../../lib/format'

interface NetGstRowProps {
  rawAmount: string | number | null | undefined
}

export function NetGstRow({ rawAmount }: NetGstRowProps) {
  const presentation = getNetGstPresentation(rawAmount)

  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-700 dark:text-[#E5E7EB]">
            {presentation.label}
          </span>
          {presentation.badge && (
            <span
              className={
                presentation.isCredit
                  ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }
            >
              {presentation.badge}
            </span>
          )}
        </div>
        {presentation.helperText && (
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
            {presentation.helperText}
          </p>
        )}
      </div>
      <span className="shrink-0 text-right text-sm tabular-nums text-slate-900 dark:text-[#E5E7EB]">
        {presentation.formattedAmount}
      </span>
    </div>
  )
}

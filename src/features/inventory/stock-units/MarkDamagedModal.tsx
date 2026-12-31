import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { parseApiError } from '../../../lib/format'
import { isCompanyAdmin } from '../../../lib/modules'
import { useAuth } from '../../auth/AuthContext'
import { markStockUnitDamaged, type StockUnit } from './stockUnitsApi'

const notesSchema = z.object({
  notes: z.string().trim().min(1, 'Enter the reason this unit is damaged.'),
})

type NotesForm = z.infer<typeof notesSchema>

export function MarkDamagedModal({
  unit,
  onClose,
}: {
  unit: StockUnit
  onClose: () => void
}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canManage = isCompanyAdmin(user)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<NotesForm>({
    resolver: zodResolver(notesSchema),
    defaultValues: { notes: '' },
  })
  const mutation = useMutation({
    mutationFn: (notes: string) => markStockUnitDamaged(unit.id, notes),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['stock-units'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-unit', unit.id] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['low-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ])
      toast.success(`${unit.serial_number} marked as damaged.`)
      onClose()
    },
    onError: (error) => toast.error(parseApiError(error).message),
  })

  if (!canManage) return null

  const submit = handleSubmit(async ({ notes }) => {
    try {
      await mutation.mutateAsync(notes)
    } catch (error) {
      const parsed = parseApiError(error)
      if (typeof parsed.details === 'object' && parsed.details !== null && 'notes' in parsed.details) {
        const detail = parsed.details.notes
        const message =
          typeof detail === 'string'
            ? detail
            : Array.isArray(detail)
              ? detail.filter((item): item is string => typeof item === 'string').join(' ')
              : undefined
        if (message) setError('notes', { type: 'server', message })
      }
    }
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <section
        aria-labelledby="mark-damaged-title"
        aria-modal="true"
        className="w-[calc(100vw-2rem)] max-h-[90dvh] max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 dark:border-[#343942] dark:bg-[#22252A]"
        role="dialog"
      >
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            <AlertTriangle aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#E5E7EB]" id="mark-damaged-title">
              Mark unit as damaged?
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#9CA3AF]">
              <span className="font-mono font-medium text-slate-900 dark:text-[#E5E7EB]">{unit.serial_number}</span>
              {' · '}{unit.product_name} ({unit.product_sku})
            </p>
          </div>
        </div>
        <p className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          This unit will be permanently removed from sellable in-stock inventory.
        </p>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-[#E5E7EB]" htmlFor="damage-notes">
              Damage reason
            </label>
            <textarea
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB] dark:focus:border-[#60A5FA]"
              id="damage-notes"
              rows={4}
              {...register('notes')}
            />
            {errors.notes && (
              <p className="mt-1 text-xs text-rose-700 dark:text-rose-300" role="alert">{errors.notes.message}</p>
            )}
            {mutation.isError && (
              <p className="mt-2 text-xs text-rose-700 dark:text-rose-300" role="alert">
                {parseApiError(mutation.error).message}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
              disabled={mutation.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={mutation.isPending}
              type="submit"
            >
              {mutation.isPending ? 'Saving…' : 'Mark damaged'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

import { ArrowUpRight } from 'lucide-react'

interface PagePlaceholderProps {
  title: string
  description: string
}

export function PagePlaceholder({ title, description }: PagePlaceholderProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#343942] dark:bg-[#22252A]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-[#E5E7EB]">{title}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">{description}</p>
        </div>
        <ArrowUpRight aria-hidden="true" className="text-slate-400 dark:text-[#9CA3AF]" size={18} />
      </div>
      <div className="mt-8 rounded-md border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center dark:border-[#343942] dark:bg-[#2A2E35]">
        <p className="text-sm font-medium text-slate-700 dark:text-[#E5E7EB]">Your {title.toLowerCase()} workspace</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9CA3AF]">This section is ready for your business data.</p>
      </div>
    </section>
  )
}

import { cn } from '../../lib/cn'

export function AppFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        'w-full px-4 py-4 text-center text-xs text-slate-500 dark:text-[#9CA3AF]',
        className,
      )}
    >
      Developed by{' '}
      <a
        className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline dark:text-[#E5E7EB] dark:hover:text-white"
        href="https://husnoorinfotech.in/"
        rel="noopener noreferrer"
        target="_blank"
      >
        Husnoor Infotech
      </a>
    </footer>
  )
}

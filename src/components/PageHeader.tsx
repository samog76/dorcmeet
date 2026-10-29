import type { ReactNode } from 'react'

/** The title block every tab starts with, so headings line up as you move between pages. */
export function PageHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex animate-[rise_.5s_both] items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[38px] font-normal leading-[1.02] tracking-[-0.01em] lg:text-[46px]">{title}</h1>
        {sub && <p className="mt-0.5 text-[13px] text-dusk-500">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-1.5 pb-0.5">{action}</div>}
    </header>
  )
}

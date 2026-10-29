import type { ReactNode } from 'react'

/** The title block every tab starts with, so headings line up as you move between pages. */
export function PageHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="h-display text-[2.5rem] leading-[1.05] lg:text-5xl">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-mist">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2 pb-0.5">{action}</div>}
    </header>
  )
}

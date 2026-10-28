import { motion } from 'framer-motion'
import { ArrowLeft, Flag, LayoutDashboard, ScrollText, ShieldCheck, UsersRound, CalendarDays, Wallet } from 'lucide-react'
import { NavLink, Navigate, useLocation, useOutlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { LogoMark } from '../../components/Logo'
import { Aurora } from '../../components/Aurora'

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/reports', label: 'Reports', icon: Flag },
  { to: '/admin/users', label: 'Users', icon: UsersRound },
  { to: '/admin/hangouts', label: 'Hangouts', icon: CalendarDays },
  { to: '/admin/payments', label: 'Payments', icon: Wallet },
  { to: '/admin/log', label: 'Audit log', icon: ScrollText },
]

export function AdminShell() {
  const { isAdmin, profileChecked } = useAuth()
  const outlet = useOutlet()
  const location = useLocation()
  const [openReports, setOpenReports] = useState(0)

  useEffect(() => {
    if (!isAdmin) return
    const load = () =>
      supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open').then(({ count }) => setOpenReports(count ?? 0))
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [isAdmin, location.pathname])

  // UI guard only; every admin query is re-checked by the database
  if (profileChecked && !isAdmin) return <Navigate to="/app" replace />

  return (
    <div className="noise relative flex min-h-dvh bg-ink">
      <Aurora intensity={0.35} />
      <aside className="sticky top-0 z-20 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-night/70 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <LogoMark size={30} />
          <div>
            <p className="font-display text-xl leading-none">dorcmeet</p>
            <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold"><ShieldCheck size={12} /> Admin</p>
          </div>
        </div>
        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              {({ isActive }) => (
                <div className={`relative flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition ${isActive ? 'text-white' : 'text-mist hover:text-white'}`}>
                  {isActive && <motion.span layoutId="admin-pill" className="absolute inset-0 rounded-2xl border border-line bg-white/[0.07]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <Icon size={18} className="relative" />
                  <span className="relative">{label}</span>
                  {label === 'Reports' && openReports > 0 && <span className="relative ml-auto rounded-full bg-ember px-2 py-0.5 text-xs text-ink">{openReports}</span>}
                </div>
              )}
            </NavLink>
          ))}
        </nav>
        <NavLink to="/app" className="btn-ghost mt-auto text-sm"><ArrowLeft size={16} /> Back to app</NavLink>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* mobile header + tabs */}
        <header className="sticky top-0 z-30 border-b border-line bg-ink/80 pt-[calc(var(--safe-top)+10px)] backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 pb-2">
            <div className="flex items-center gap-2">
              <LogoMark size={26} />
              <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-gold"><ShieldCheck size={13} /> Admin</span>
            </div>
            <NavLink to="/app" className="flex items-center gap-1 text-sm text-mist"><ArrowLeft size={16} /> App</NavLink>
          </div>
          <nav className="scrollbar-none flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className="relative shrink-0">
                {({ isActive }) => (
                  <span className={`relative block rounded-full px-3.5 py-2 text-sm font-semibold ${isActive ? 'text-ink' : 'text-mist'}`}>
                    {isActive && <motion.span layoutId="admin-tab" className="absolute inset-0 rounded-full bg-gold" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                    <span className="relative">{label}{label === 'Reports' && openReports > 0 ? ` · ${openReports}` : ''}</span>
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="relative flex-1 px-4 pb-16 pt-5 lg:px-10 lg:pt-10">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-6xl">
            {outlet}
          </motion.div>
        </main>
      </div>
    </div>
  )
}

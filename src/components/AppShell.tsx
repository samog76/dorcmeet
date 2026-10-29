import { motion } from 'framer-motion'
import { Compass, Crown, EyeOff, Map as MapIcon, MessageCircle, ShieldCheck, Sparkles, UsersRound, UserRound } from 'lucide-react'
import { isPlus } from '../lib/plus'
import { NavLink, useLocation, useOutlet } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from './Avatar'
import { LogoMark, Wordmark } from './Logo'
import { Aurora } from './Aurora'
import { InstallBanner } from './InstallSheet'
import { WifiOff } from 'lucide-react'
import { EASE_OUT, pageVariants, spring } from '../lib/motion'
import { useShareSpot } from '../hooks/useShareSpot'

const NAV = [
  { to: '/app', label: 'Discover', icon: Compass, end: true },
  { to: '/app/chats', label: 'Chats', icon: MessageCircle },
  { to: '/app/map', label: 'Map', icon: MapIcon },
  { to: '/app/hangouts', label: 'Hangouts', icon: UsersRound },
  { to: '/app/guide', label: 'Guide', icon: Sparkles, desktopOnly: true },
  { to: '/app/me', label: 'Me', icon: UserRound },
]
// the phone tab bar keeps five tabs; Guide is linked from Me there
const TABS = NAV.filter((n) => !n.desktopOnly)

export function AppShell() {
  const { profile, isAdmin, session } = useAuth()
  useShareSpot(session?.user.id)
  const { unreadTotal, crushCount } = useInbox()
  const { hide } = useDiscreet()
  const location = useLocation()
  const outlet = useOutlet()
  const lastTap = useRef(0)
  const immersive = /^\/app\/(chat|find)\//.test(location.pathname)
  // the map fills the screen between the top bar and the tab bar instead of scrolling
  const fullBleed = location.pathname === '/app/map'
  // each tab opens at its top instead of inheriting the last page's scroll position
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  const logoTap = () => {
    const now = Date.now()
    if (now - lastTap.current < 350) hide()
    lastTap.current = now
  }

  return (
    <div className="noise relative flex min-h-dvh bg-ink">
      <Aurora intensity={0.6} />

      {/* desktop sidebar */}
      <aside className="sticky top-0 z-20 hidden h-dvh w-72 shrink-0 flex-col border-r border-line bg-night/60 px-5 py-6 backdrop-blur-xl lg:flex">
        <button onClick={logoTap} className="flex items-center gap-2.5 px-2" aria-label="dorcmeet (double-tap to hide)">
          <LogoMark size={34} />
          <Wordmark />
        </button>
        <nav className="mt-10 flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="relative">
              {({ isActive }) => (
                <div className={`relative flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold transition ${isActive ? 'text-white' : 'text-mist hover:text-white'}`}>
                  {isActive && (
                    <motion.span layoutId="side-pill" className="absolute inset-0 rounded-2xl border border-line bg-white/[0.07]" transition={spring.snappy} />
                  )}
                  <Icon size={20} className="relative" />
                  <span className="relative">{label}</span>
                  {label === 'Chats' && unreadTotal > 0 && (
                    <span className="relative ml-auto rounded-full bg-ember px-2 py-0.5 text-xs text-ink">{unreadTotal}</span>
                  )}
                </div>
              )}
            </NavLink>
          ))}
          <NavLink to="/app/plus" className="mt-2 flex items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3 font-semibold text-gold hover:bg-gold/15">
            <Crown size={20} /> {isPlus(profile) ? 'Plus' : 'Get Plus'}
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className="mt-2 flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold text-gold hover:bg-gold/10">
              <ShieldCheck size={20} /> Admin
            </NavLink>
          )}
        </nav>
        {crushCount > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-8 rounded-3xl border border-gold/30 bg-gold/10 p-4">
            <p className="text-2xl">🤫</p>
            <p className="mt-1 text-sm font-semibold text-gold">
              {crushCount} {crushCount === 1 ? 'person has' : 'people have'} a secret crush on you
            </p>
            <p className="mt-1 text-xs text-mist">Crush them back to find out who.</p>
          </motion.div>
        )}
        <div className="mt-auto flex items-center gap-3 rounded-2xl border border-line bg-white/[0.03] p-3">
          {profile && <Avatar profile={profile} size={40} />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{profile?.first_name || 'You'}</p>
            <p className="truncate text-xs text-mist">{profile?.alias}</p>
          </div>
          <button onClick={hide} className="grid h-9 w-9 place-items-center rounded-xl text-mist hover:bg-white/5 hover:text-white" title="Quick hide (Esc)" aria-label="Quick hide">
            <EyeOff size={18} />
          </button>
        </div>
      </aside>

      <div className={`relative z-10 flex min-w-0 flex-1 flex-col ${fullBleed ? 'h-dvh' : ''}`}>
        {/* mobile top bar */}
        {!immersive && (
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ink/70 px-4 pb-3 pt-[calc(var(--safe-top)+12px)] backdrop-blur-xl lg:hidden">
            <button onClick={logoTap} className="flex items-center gap-2" aria-label="dorcmeet (double-tap to hide)">
              <LogoMark size={28} />
              <Wordmark className="text-2xl" />
            </button>
            <div className="flex items-center gap-2">
              {crushCount > 0 && (
                <NavLink to="/app/likes">
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="chip border-gold/30 bg-gold/10 py-1 text-xs text-gold">
                    🤫 {crushCount}
                  </motion.span>
                </NavLink>
              )}
              <NavLink to="/app/plus" className={`grid h-10 w-10 place-items-center rounded-full active:scale-95 ${isPlus(profile) ? 'bg-gold/15 text-gold' : 'bg-white/5 text-gold'}`} aria-label="dorcmeet Plus">
                <Crown size={18} />
              </NavLink>
              <button onClick={hide} className="grid h-10 w-10 place-items-center rounded-full bg-white/5 text-mist active:scale-95" aria-label="Quick hide">
                <EyeOff size={18} />
              </button>
            </div>
          </header>
        )}

        <main className={`relative flex-1 ${immersive || fullBleed ? 'min-h-0' : 'pb-[calc(var(--safe-bottom)+96px)] lg:pb-8'}`}>
          {/* enter-only transition: exit animations kept the old page mounted under the new one.
              Tabs fade up in place; chat and Find slide in from the side like a pushed screen. */}
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial={immersive ? 'push' : 'tab'}
            animate="in"
            transition={{ duration: immersive ? 0.34 : 0.26, ease: EASE_OUT }}
            className="h-full"
          >
            {outlet}
          </motion.div>
        </main>

        {!online && (
          <div className="fixed inset-x-0 top-[calc(var(--safe-top)+8px)] z-[70] flex justify-center px-4">
            <span className="chip border-gold/40 bg-night/95 text-gold shadow-card"><WifiOff size={14} /> You’re offline — reconnecting…</span>
          </div>
        )}
        {!immersive && <InstallBanner />}

        {/* mobile bottom nav */}
        {!immersive && (
          <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(var(--safe-bottom)+10px)] lg:hidden">
            {/* fade the page out under the bar so scrolled content never collides with the labels */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(var(--safe-bottom)+112px)] bg-gradient-to-t from-ink via-ink/85 to-transparent" />
            <div className="glass relative mx-auto flex max-w-md items-center justify-between rounded-[1.75rem] bg-night/80 px-2 py-2 shadow-card">
              {TABS.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className="relative flex-1" aria-label={label}>
                  {({ isActive }) => (
                    <div className="relative flex flex-col items-center gap-0.5 py-2">
                      {isActive && (
                        <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-2xl bg-white/[0.08]" transition={spring.snappy} />
                      )}
                      <motion.div animate={{ y: isActive ? -1 : 0, scale: isActive ? 1.08 : 1 }} transition={spring.snappy} className="relative">
                        <Icon size={21} className={isActive ? 'text-gold' : 'text-mist'} />
                        {label === 'Chats' && unreadTotal > 0 && (
                          <span className="absolute -right-2 -top-1.5 min-w-[18px] rounded-full bg-ember px-1 text-center text-[10px] font-bold leading-[18px] text-ink">
                            {unreadTotal > 9 ? '9+' : unreadTotal}
                          </span>
                        )}
                      </motion.div>
                      <span className={`relative text-[10px] font-semibold ${isActive ? 'text-white' : 'text-mist'}`}>{label}</span>
                    </div>
                  )}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}

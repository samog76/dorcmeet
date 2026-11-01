import { motion } from 'framer-motion'
import { ArrowClockwise, Bell, ChatCircle, Compass, CrownSimple, EyeSlash, MapTrifold, ShieldCheck, Sparkle, StarFour, User, UsersThree, WifiSlash, type Icon } from '@phosphor-icons/react'
import { isPlus } from '../lib/plus'
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from './Avatar'
import { LogoMark, Wordmark } from './Logo'
import { Aurora } from './Aurora'
import { InstallBanner } from './InstallSheet'
import { CampusPrompt } from './CampusPrompt'
import { spring } from '../lib/motion'
import { kindFor, withViewTransition } from '../lib/viewTransition'
import { useShareSpot } from '../hooks/useShareSpot'
import { AnnouncementsSheet } from './Announcements'
import { useAnnouncements } from '../hooks/useAnnouncements'
import { useAppUpdate } from '../hooks/useAppUpdate'
import { useWarnings } from '../hooks/useWarnings'
import { WarningNotice } from './WarningNotice'
import { MatchCelebration } from './MatchCelebration'
import { useVtNavigate } from '../hooks/useVtNavigate'

const NAV: { to: string; label: string; icon: Icon; end?: boolean; desktopOnly?: boolean }[] = [
  { to: '/app', label: 'Discover', icon: Compass, end: true },
  { to: '/app/chats', label: 'Chats', icon: ChatCircle },
  { to: '/app/map', label: 'Map', icon: MapTrifold },
  { to: '/app/hangouts', label: 'Hangouts', icon: UsersThree },
  { to: '/app/guide', label: 'Guide', icon: Sparkle, desktopOnly: true },
  { to: '/app/me', label: 'Me', icon: User },
]
// the phone tab bar keeps five tabs; Guide is linked from Me there
const TABS = NAV.filter((n) => !n.desktopOnly)
const activeIndex = (list: typeof NAV, path: string) =>
  list.findIndex((n) => (n.end ? path === n.to : path === n.to || path.startsWith(n.to + '/')))

export function AppShell() {
  const { profile, isAdmin, session } = useAuth()
  useShareSpot(session?.user.id)
  const { unreadTotal, crushCount, celebration, endCelebration } = useInbox()
  const vtNavigate = useVtNavigate()
  const news = useAnnouncements(session?.user.id)
  const update = useAppUpdate()
  const warnings = useWarnings(session?.user.id)
  const { hide, hidden } = useDiscreet()
  const location = useLocation()
  const navigate = useNavigate()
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

  // every in-app link changes screen through a view transition: tabs rise, chats/Find push, back pops
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.origin !== window.location.origin) return
      const to = a.pathname + a.search + a.hash
      if (!to.startsWith('/app') || to === pathRef.current) return
      e.preventDefault()
      withViewTransition(kindFor(pathRef.current, a.pathname), () => navigate(to))
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [navigate])

  // tapping a notification while the app is open: the service worker asks us to route in place
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMsg = (e: MessageEvent) => {
      const url = e.data?.type === 'dm:navigate' ? String(e.data.url) : ''
      if (url.startsWith('/app')) withViewTransition(kindFor(pathRef.current, url.split('?')[0]), () => navigate(url))
    }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [navigate])

  // a new announcement pops up once, a moment after the app opens (never over a chat or call, Quick
  // Hide, or the one-time campus question); a tapped announcement notification (?news=1) opens it now
  const { show: showNews, unread: newsUnread } = news
  const warningPending = !!warnings.current
  const autoShown = useRef(false)
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('news') === '1') {
      params.delete('news')
      navigate({ pathname: location.pathname, search: params.toString() ? `?${params}` : '' }, { replace: true })
      autoShown.current = true
      showNews()
      return
    }
    if (autoShown.current || hidden || immersive || !profile?.campus || newsUnread === 0 || warningPending) return
    const t = setTimeout(() => {
      autoShown.current = true
      showNews()
    }, 1200)
    return () => clearTimeout(t)
  }, [location.search, location.pathname, navigate, hidden, immersive, profile?.campus, newsUnread, showNews, warningPending])

  const logoTap = () => {
    const now = Date.now()
    if (now - lastTap.current < 350) hide()
    lastTap.current = now
  }

  const plus = isPlus(profile)
  const sideIdx = activeIndex(NAV, location.pathname)
  const tabIdx = activeIndex(TABS, location.pathname)

  return (
    <div className="relative flex min-h-dvh bg-ink">
      <Aurora />

      {/* desktop sidebar */}
      <aside className="sticky top-0 z-20 hidden h-dvh w-[232px] shrink-0 flex-col bg-surface/45 px-3.5 py-[22px] backdrop-blur-[20px] lg:flex" style={{ viewTransitionName: 'sidebar' }}>
        <div className="pointer-events-none absolute bottom-12 right-0 top-12 w-px bg-gradient-to-b from-transparent via-line to-transparent" />
        <button onClick={logoTap} className="flex items-center gap-2.5 px-2" aria-label={plus ? 'dorcmeet Plus (double-tap to hide)' : 'dorcmeet (double-tap to hide)'}>
          <LogoMark size={30} />
          <Wordmark className="text-[27px]" plus={plus} />
        </button>
        <nav className="relative mt-[34px] flex flex-col">
          {sideIdx >= 0 && (
            <motion.span
              className="absolute left-0 h-11 w-0.5 rounded-sm bg-ember-grad shadow-[0_0_14px_#FF6B5B]"
              initial={false}
              animate={{ top: sideIdx * 44 }}
              transition={spring.indicator}
            />
          )}
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              {({ isActive }) => (
                <span className={`flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-sm font-medium transition-colors ${isActive ? 'bg-cream/[0.06] text-cream' : 'text-dusk-500 hover:text-cream'}`}>
                  <Icon size={20} weight={isActive ? 'fill' : 'regular'} className={isActive ? 'text-gold' : ''} />
                  {label}
                  {label === 'Chats' && unreadTotal > 0 && <span className="tag-gold ml-auto">{unreadTotal}</span>}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <button onClick={news.show} className="flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-sm font-medium text-dusk-500 transition-colors hover:text-cream">
          <Bell size={20} />
          Announcements
          {news.unread > 0 && <span className="tag-gold ml-auto">{news.unread}</span>}
        </button>
        <NavLink to="/app/plus" className="btn-primary mt-3.5 h-10 justify-start px-3.5">
          <CrownSimple size={18} /> {plus ? 'Plus' : 'Get Plus'}
        </NavLink>
        {isAdmin && (
          <NavLink to="/admin" className="btn-text mt-2 h-10 justify-start px-3.5">
            <ShieldCheck size={18} /> Admin
          </NavLink>
        )}
        {crushCount > 0 && (
          <NavLink to="/app/likes" className="mt-6 block animate-rise rounded-[14px] bg-[color-mix(in_srgb,#FF6B5B_8%,#2C1F21)] p-3.5 shadow-[inset_0_0_0_1px_#5E2620]">
            <StarFour size={18} weight="fill" className="text-ember" style={{ animation: 'breathe 2.4s infinite' }} />
            <p className="mb-0.5 mt-2 text-[13px] font-medium text-ember-200">
              {crushCount} {crushCount === 1 ? 'person has' : 'people have'} a secret crush on you
            </p>
            <p className="text-xs text-dusk-500">Crush them back to find out who.</p>
          </NavLink>
        )}
        <div className="mt-auto flex items-center gap-2.5 rounded-[14px] bg-surface p-2.5">
          {profile && <Avatar profile={profile} size={36} />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{profile?.first_name || 'You'}</p>
            <p className="truncate text-[11px] text-dusk-500">{profile?.alias}</p>
          </div>
          <button onClick={hide} className="grid h-[38px] w-[38px] place-items-center rounded-[14px] text-dusk-400 transition hover:bg-cream/[0.07] hover:text-cream" title="Quick hide (Esc)" aria-label="Quick hide">
            <EyeSlash size={18} />
          </button>
        </div>
      </aside>

      <div className={`relative z-10 flex min-w-0 flex-1 flex-col ${fullBleed ? 'h-dvh' : ''}`}>
        {/* phone top bar */}
        {!immersive && (
          <header className="sticky top-0 z-30 bg-ink/75 pt-[var(--safe-top)] backdrop-blur-xl lg:hidden" style={{ viewTransitionName: 'topbar' }}>
            <div className="flex h-[54px] items-center justify-between px-4">
              <button onClick={logoTap} className="flex items-center gap-2" aria-label={plus ? 'dorcmeet Plus (double-tap to hide)' : 'dorcmeet (double-tap to hide)'}>
                <LogoMark size={26} />
                {/* the smallest phones keep just the mark so the buttons on the right have room */}
                <Wordmark plus={plus} className="max-[359px]:hidden" />
              </button>
              <div className="flex items-center gap-1">
                {crushCount > 0 && (
                  <NavLink to="/app/likes" className="mr-1" aria-label={`${crushCount} secret crushes`}>
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.pop} className="tag-gold gap-[5px]">
                      <StarFour size={11} weight="fill" /> {crushCount}
                    </motion.span>
                  </NavLink>
                )}
                <button onClick={news.show} className="relative grid h-[38px] w-[38px] place-items-center rounded-full text-dusk-300 transition hover:bg-cream/[0.07] active:scale-95" aria-label={news.unread ? `Announcements, ${news.unread} new` : 'Announcements'}>
                  <Bell size={19} />
                  {news.unread > 0 && <span className="absolute right-[8px] top-[8px] h-2 w-2 rounded-full bg-ember shadow-[0_0_8px_#FF6B5B]" />}
                </button>
                <NavLink to="/app/plus" className="grid h-[38px] w-[38px] place-items-center rounded-full text-ember transition hover:bg-ember/[0.12] active:scale-95" aria-label="dorcmeet Plus">
                  <CrownSimple size={19} weight={plus ? 'fill' : 'regular'} />
                </NavLink>
                <button onClick={hide} className="grid h-[38px] w-[38px] place-items-center rounded-full text-dusk-400 transition hover:bg-cream/[0.07] active:scale-95" aria-label="Quick hide">
                  <EyeSlash size={19} />
                </button>
              </div>
            </div>
            <div className="rule-fade" />
          </header>
        )}

        <main
          className={`relative flex-1 ${immersive || fullBleed ? 'min-h-0' : 'pb-[calc(var(--safe-bottom)+110px)] lg:pb-8 [@media(max-height:480px)]:pb-[calc(var(--safe-bottom)+64px)]'}`}
          style={{ viewTransitionName: 'screen' }}
        >
          <div className="h-full">{outlet}</div>
        </main>

        {update.ready && (
          <div className="fixed inset-x-0 bottom-[calc(var(--safe-bottom)+96px)] z-[70] flex justify-center px-4 lg:bottom-6">
            <button onClick={update.reload} className="tag-gold animate-rise gap-2 bg-night/95 px-4 py-2 text-[13px] shadow-card">
              <ArrowClockwise size={14} /> New version of dorcmeet. Tap to refresh
            </button>
          </div>
        )}
        {!online && (
          <div className="fixed inset-x-0 top-[calc(var(--safe-top)+8px)] z-[70] flex justify-center px-4">
            <span className="tag-gold bg-night/95 shadow-card"><WifiSlash size={14} /> You’re offline — reconnecting…</span>
          </div>
        )}
        {!immersive && <InstallBanner />}
        <CampusPrompt />
        {!hidden && <WarningNotice warning={warnings.current} onAck={warnings.ack} />}
        <AnnouncementsSheet items={news.items} open={news.open} onClose={news.close} newSince={news.newSince} />
        <MatchCelebration
          me={profile}
          peer={hidden ? null : (celebration?.peer ?? null)}
          crush={!!celebration?.crush}
          onClose={endCelebration}
          onChat={() => {
            const id = celebration?.matchId
            endCelebration()
            if (id) vtNavigate(`/app/chat/${id}`)
          }}
        />

        {/* phone tab bar: floats 22px above the bottom, an indicator line springs between tabs */}
        {!immersive && (
          <>
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(var(--safe-bottom)+130px)] bg-gradient-to-t from-ink from-35% to-transparent lg:hidden [@media(max-height:480px)]:h-[calc(var(--safe-bottom)+64px)]" />
            <nav className="fixed inset-x-3 bottom-[calc(var(--safe-bottom)+22px)] z-40 lg:hidden [@media(max-height:480px)]:bottom-[calc(var(--safe-bottom)+6px)]" style={{ viewTransitionName: 'tabbar' }}>
              <div className="relative mx-auto flex max-w-md rounded-[22px] bg-surface/80 p-1.5 shadow-edge backdrop-blur-[24px] backdrop-saturate-[1.2]">
                {tabIdx >= 0 && (
                  <motion.span
                    className="absolute top-0 h-0.5 w-7 -translate-x-1/2 rounded-sm bg-ember-grad shadow-[0_0_16px_2px_rgba(255,143,107,.8)]"
                    initial={false}
                    animate={{ left: `${tabIdx * 20 + 10}%` }}
                    transition={spring.indicator}
                  />
                )}
                {TABS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} aria-label={label} className="relative flex flex-1 flex-col items-center gap-[3px] pb-1.5 pt-2 transition-transform active:scale-90 [@media(max-height:480px)]:py-1">
                    {({ isActive }) => (
                      <>
                        <span className="relative">
                          <Icon size={22} weight={isActive ? 'fill' : 'regular'} className={`transition-colors duration-300 ${isActive ? 'text-gold' : 'text-dusk-500'}`} />
                          {label === 'Chats' && unreadTotal > 0 && (
                            <span className="absolute -right-[9px] -top-[5px] h-4 min-w-4 animate-pop rounded-lg bg-ember px-1 text-center text-[10px] font-semibold leading-4 text-ink">
                              {unreadTotal > 9 ? '9+' : unreadTotal}
                            </span>
                          )}
                        </span>
                        <span className={`text-[10px] font-medium [@media(max-height:480px)]:hidden ${isActive ? 'text-cream' : 'text-dusk-500'}`}>{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </nav>
          </>
        )}
      </div>
    </div>
  )
}

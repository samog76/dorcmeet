import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CrownSimple, DeviceMobile, FloppyDisk, SealCheck, ShieldCheck, SignOut, Sparkle } from '@phosphor-icons/react'
import { InstallSheet } from '../components/InstallSheet'
import { NotificationsCard } from '../components/NotificationsCard'
import { useInstallState } from '../hooks/useInstallState'
import { isPlus } from '../lib/plus'
import { Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from '../components/Avatar'
import { PhotoGrid } from '../components/PhotoGrid'
import { ProfileDetails } from '../components/ProfileDetails'
import { CatfishPanel } from '../components/CatfishMeter'
import { SettingRow } from '../components/Switch'
import { AboutFields, BasicsFields, CampusFields, IntentFields, InterestFields, type Draft } from '../components/ProfileForm'
import type { Profile } from '../lib/types'
import { toneFor } from '../lib/util'

const TABS = ['Preview', 'Edit', 'Settings'] as const

function completeness(p: Profile) {
  const checks = [p.photos.length > 0, p.photos.length > 2, !!p.bio, p.prompts.filter((x) => x.a).length >= 2, p.interests.length >= 3, !!p.department, !!p.level]
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

export default function Me() {
  const { profile, session, updateProfile, signOut, isAdmin } = useAuth()
  const { discreet, setDiscreet } = useDiscreet()
  const toast = useToast()
  const location = useLocation()
  // /app/notifications and /app/photos land here on Settings or Edit, with that part in view
  const focus = (location.state as { focus?: string } | null)?.focus
  const [tab, setTab] = useState<(typeof TABS)[number]>(focus === 'notifications' ? 'Settings' : focus === 'photos' ? 'Edit' : 'Preview')
  const [d, setD] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const { standalone } = useInstallState()

  useEffect(() => {
    if (profile && !d) setD({ ...profile })
  }, [profile, d])

  useEffect(() => {
    if (focus !== 'notifications' || !d) return
    const t = setTimeout(() => document.getElementById('notifications')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 450)
    return () => clearTimeout(t)
  }, [focus, d])

  if (!profile || !d) return null
  const pct = completeness(profile)
  const set = (patch: Partial<Draft>) => setD((x) => (x ? { ...x, ...patch } : x))

  const save = async () => {
    setBusy(true)
    const { error } = await updateProfile(d)
    setBusy(false)
    toast(error ?? 'Profile saved', error ? 'error' : 'success')
    if (!error) setTab('Preview')
  }

  const toggle = async (patch: Partial<Profile>) => {
    const { error } = await updateProfile(patch)
    if (error) toast(error, 'error')
    else setD((x) => (x ? { ...x, ...patch } : x))
  }

  const plus = isPlus(profile)
  const tabIdx = TABS.indexOf(tab)
  const row = 'flex w-full items-center gap-3.5 rounded-card bg-surface p-4 text-left transition'

  return (
    <div className="page max-w-[640px]">
      {/* hero: the strength ring draws itself in */}
      <div className="flex items-center gap-[18px] rounded-card bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_srgb,#FF6B5B_14%,#2C1F21),#2C1F21_65%)] p-[18px]" style={{ animation: 'rise .5s both' }}>
        <div className="relative shrink-0">
          <svg className="absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] -rotate-90 overflow-visible" viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="47" fill="none" stroke="#433632" strokeWidth="3" />
            <motion.circle
              cx="50" cy="50" r="47" fill="none" stroke="#FF6B5B" strokeWidth="3" strokeLinecap="round"
              style={{ filter: 'drop-shadow(0 0 4px #FF6B5B)' }}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: pct / 100 }}
              transition={{ duration: 1.4, delay: 0.2, ease: [0.2, 0.9, 0.2, 1] }}
            />
          </svg>
          <Avatar profile={profile} size={76} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate font-display text-[38px] font-normal leading-[1.02] tracking-[-0.01em]">{profile.first_name}</h1>
            {profile.verified && <SealCheck size={20} weight="fill" className="shrink-0 text-ember" />}
          </div>
          <p className="text-[13px] text-dusk-400">“{profile.alias}”</p>
          <p className="mt-1.5 text-[13px]"><span className="font-medium text-ember">{pct}%</span> <span className="text-dusk-500">profile strength</span></p>
        </div>
      </div>

      <div className="mt-2.5" style={{ animation: 'rise .5s .04s both' }}><CatfishPanel id={profile.id} own onFix={() => setTab('Edit')} /></div>
      <Link to="/app/plus" className={`${row} mt-2.5 ${plus ? 'shadow-[inset_0_0_0_1px_#FFB547]' : 'shadow-[inset_0_0_0_1px_#5E2620] hover:shadow-[inset_0_0_0_1px_#FF6B5B]'}`} style={{ animation: 'rise .5s .06s both' }}>
        <CrownSimple size={22} weight={plus ? 'fill' : 'regular'} className={`shrink-0 ${plus ? 'text-gold' : 'text-ember'}`} />
        <span className="flex-1">
          <span className="block font-medium">{plus ? 'dorcmeet Plus' : 'Get dorcmeet Plus'}</span>
          <span className="text-[13px] text-dusk-500">
            {plus
              ? `Active until ${new Date(profile.plus_until!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
              : 'See who wants to connect, unlimited Discover, filters & more'}
          </span>
        </span>
        <ArrowRight className="shrink-0 text-ember" />
      </Link>

      <Link to="/app/guide" className={`${row} mt-2.5 hover:bg-cream/[0.04] lg:hidden`} style={{ animation: 'rise .5s .08s both' }}>
        <Sparkle size={22} className="shrink-0 text-gold" />
        <span className="flex-1">
          <span className="block font-medium">Campus guide</span>
          <span className="text-[13px] text-dusk-500">Safe meet spots, Sabbath mode and staying subtle</span>
        </span>
        <ArrowRight className="shrink-0 text-dusk-500" />
      </Link>

      {/* segmented tabs: a pill with an ember underline springs between them */}
      <div className="relative mt-4 flex rounded-[14px] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]" style={{ animation: 'rise .5s .1s both' }}>
        <motion.span
          className="absolute bottom-[3px] left-[3px] top-[3px] w-[calc((100%-6px)/3)] rounded-md bg-cream/[0.08] shadow-[inset_0_-1.5px_0_#FF6B5B]"
          initial={false}
          animate={{ x: `${tabIdx * 100}%` }}
          transition={{ type: 'spring', stiffness: 380, damping: 24 }}
        />
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`relative h-[34px] flex-1 text-[13px] font-medium transition-colors duration-300 ${tab === t ? 'text-cream' : 'text-dusk-500'}`}>
            {t}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.2, 0.9, 0.2, 1] }} className="mt-3.5">
          {tab === 'Preview' && (
            <div className="rounded-card bg-surface p-[18px]">
              {profile.photos.length > 0 ? (
                <div className="scrollbar-none -mx-[18px] mb-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px]">
                  {profile.photos.map((src) => (
                    <img key={src} src={src} alt="" className="aspect-[3/4] w-[60%] shrink-0 snap-center rounded-[14px] object-cover sm:w-[40%]" />
                  ))}
                </div>
              ) : (
                <div className="mb-4 grid h-[220px] place-items-center overflow-hidden rounded-[14px] text-[120px] font-medium text-ember-100/90" style={{ background: toneFor(profile.id) }}>
                  {(profile.first_name || profile.alias || '?')[0]}
                </div>
              )}
              <ProfileDetails profile={profile} meter={false} />
              <p className="mt-3.5 text-center text-xs text-dusk-600">This is how others see you.</p>
            </div>
          )}

          {tab === 'Edit' && session && (
            <div className="flex flex-col gap-3 pb-24">
              <Section title="Photos"><PhotoGrid uid={session.user.id} photos={d.photos} onChange={(photos) => set({ photos })} /></Section>
              <Section title="Basics"><BasicsFields d={d} set={set} lockGender={!!profile.gender} /></Section>
              <Section title="Campus"><CampusFields d={d} set={set} /></Section>
              <Section title="Here for"><IntentFields d={d} set={set} /></Section>
              <Section title="Interests"><InterestFields d={d} set={set} /></Section>
              <Section title="About"><AboutFields d={d} set={set} /></Section>
              <div className="fixed inset-x-0 bottom-[calc(var(--safe-bottom)+96px)] z-30 flex justify-center px-4 lg:bottom-6 lg:left-[232px]">
                <motion.button initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }} className="btn-primary h-11 w-full max-w-md shadow-[0_0_30px_-8px_#FF6B5B]" onClick={save} disabled={busy}>
                  <FloppyDisk size={18} /> {busy ? 'Saving…' : 'Save changes'}
                </motion.button>
              </div>
            </div>
          )}

          {tab === 'Settings' && (
            <div className="flex flex-col gap-2.5">
              <div className="divide-y divide-cream/[0.06] rounded-card bg-surface px-4">
                <SettingRow title="Discreet mode" body="Tab shows “Study Planner”, previews and names hidden in chats, photos blurred in lists." checked={discreet} onChange={setDiscreet} />
                {plus ? (
                  <SettingRow title="Stealth mode" body="Only people you’ve said yes to can find you in Discover." checked={profile.stealth} onChange={(v) => toggle({ stealth: v })} />
                ) : (
                  <Link to="/app/plus" className="flex items-center gap-3.5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium">Stealth mode <span className="tag-outline gap-[3px] px-[7px] py-px text-[10px]"><CrownSimple size={11} /> Plus</span></p>
                      <p className="mt-0.5 text-[13px] text-dusk-500">Only people you’ve said yes to can find you in Discover.</p>
                    </div>
                    <ArrowRight className="shrink-0 text-ember" />
                  </Link>
                )}
                <SettingRow title="Sabbath mode" body="Pause Discover from Friday sunset to Saturday sunset." checked={profile.sabbath_mode} onChange={(v) => toggle({ sabbath_mode: v })} />
              </div>
              <div id="notifications" className={`scroll-mt-24 rounded-card ${focus === 'notifications' ? 'animate-[pulseRing_1.6s_.6s_2]' : ''}`}><NotificationsCard /></div>
              <button onClick={() => setInstallOpen(true)} className={`${row} hover:bg-cream/[0.04]`}>
                <DeviceMobile size={22} className="shrink-0 text-ember" />
                <span className="flex-1">
                  <span className="block font-medium">{standalone ? 'App installed' : 'Add to Home Screen'}</span>
                  <span className="text-[13px] text-dusk-500">{standalone ? 'You’re using the dorcmeet app.' : 'Use dorcmeet like an app — choose the real or a disguised icon.'}</span>
                </span>
                <ArrowRight className="shrink-0 text-ember" />
              </button>
              <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
              <div className="rounded-card bg-surface p-4">
                <p className="font-medium">Quick Hide</p>
                <p className="mt-1 text-[13px] text-dusk-500">
                  Double-tap the dorcmeet logo, tap the eye icon, or press <kbd className="tag-neutral px-1.5 py-px font-sans">Esc</kbd> to instantly switch to a plain study planner. To come back, press and hold the “Study Planner” title (or triple-tap it).
                </p>
              </div>
              {isAdmin && (
                <Link to="/admin" className={`${row} shadow-[inset_0_0_0_1px_#553A14] hover:bg-cream/[0.04]`}>
                  <ShieldCheck size={22} className="shrink-0 text-gold" />
                  <span className="flex-1">
                    <span className="block font-medium">Admin dashboard</span>
                    <span className="text-[13px] text-dusk-500">Reports, users, hangouts and stats</span>
                  </span>
                  <ArrowRight className="shrink-0 text-gold" />
                </Link>
              )}
              <div className="rounded-card bg-surface p-4 text-[13px] text-dusk-500">
                Signed in as <span className="text-cream">{session?.user.email}</span>
              </div>
              <button className="btn-ghost h-11 w-full text-ember-300" onClick={signOut}>
                <SignOut size={18} /> Sign out
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card bg-surface p-[18px]">
      <h2 className="mb-3 font-display text-[28px] font-normal leading-[1.02] tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  )
}

import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, Crown, LogOut, Save, ShieldCheck, Smartphone, Sparkles } from 'lucide-react'
import { InstallSheet } from '../components/InstallSheet'
import { NotificationsCard } from '../components/NotificationsCard'
import { useInstallState } from '../hooks/useInstallState'
import { isPlus } from '../lib/plus'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from '../components/Avatar'
import { PhotoGrid } from '../components/PhotoGrid'
import { ProfileDetails } from '../components/ProfileDetails'
import { SettingRow } from '../components/Switch'
import { AboutFields, BasicsFields, CampusFields, IntentFields, InterestFields, type Draft } from '../components/ProfileForm'
import type { Profile } from '../lib/types'

const TABS = ['Preview', 'Edit', 'Settings'] as const

function completeness(p: Profile) {
  const checks = [p.photos.length > 0, p.photos.length > 2, !!p.bio, p.prompts.filter((x) => x.a).length >= 2, p.interests.length >= 3, !!p.department, !!p.level]
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

export default function Me() {
  const { profile, session, updateProfile, signOut, isAdmin } = useAuth()
  const { discreet, setDiscreet } = useDiscreet()
  const toast = useToast()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Preview')
  const [d, setD] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const { standalone } = useInstallState()

  useEffect(() => {
    if (profile && !d) setD({ ...profile })
  }, [profile, d])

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

  return (
    <div className="page max-w-2xl">
      {/* hero */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden p-6">
        <div className="absolute inset-0 bg-gradient-to-br from-ember/15 via-transparent to-iris/15" />
        <div className="relative flex items-center gap-5">
          <div className="relative">
            <svg className="absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] -rotate-90" viewBox="0 0 100 100">
              <defs>
                <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#FF6B5B" />
                  <stop offset="1" stopColor="#FFB547" />
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="4" />
              <motion.circle cx="50" cy="50" r="47" fill="none" stroke="url(#ring-grad)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: pct / 100 }} transition={{ duration: 1.2, ease: 'easeOut' }} />
            </svg>
            <Avatar profile={profile} size={88} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="h-display truncate text-4xl">{profile.first_name}</h1>
              {profile.verified && <BadgeCheck className="shrink-0 text-iris" />}
            </div>
            <p className="text-sm italic text-mist">“{profile.alias}”</p>
            <p className="mt-2 text-sm"><span className="font-semibold text-gold">{pct}%</span> <span className="text-mist">profile strength</span></p>
          </div>
        </div>
      </motion.div>

      <Link to="/app/plus" className={`mt-4 flex items-center gap-4 rounded-3xl border p-4 transition hover:bg-white/[0.04] ${isPlus(profile) ? 'border-gold/40 bg-gold/[0.07]' : 'border-line bg-surface'}`}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-ember-grad text-ink"><Crown size={20} /></span>
        <span className="flex-1">
          <span className="block font-semibold">{isPlus(profile) ? 'dorcmeet Plus' : 'Get dorcmeet Plus'}</span>
          <span className="text-sm text-mist">
            {isPlus(profile)
              ? `Active until ${new Date(profile.plus_until!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
              : 'See who wants to connect, unlimited Discover, filters & more'}
          </span>
        </span>
        <span className="text-gold">→</span>
      </Link>

      <Link to="/app/guide" className="mt-3 flex items-center gap-4 rounded-3xl border border-line bg-surface p-4 transition hover:bg-white/[0.04] lg:hidden">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-iris/15 text-iris"><Sparkles size={20} /></span>
        <span className="flex-1">
          <span className="block font-semibold">Campus guide</span>
          <span className="text-sm text-mist">Safe meet spots, Sabbath mode and staying subtle</span>
        </span>
        <span className="text-mist">→</span>
      </Link>

      {/* tabs */}
      <div className="glass mt-5 flex rounded-2xl p-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className="relative flex-1 rounded-xl py-2.5 text-sm font-semibold">
            {tab === t && <motion.span layoutId="me-tab" className="absolute inset-0 rounded-xl bg-white/10" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className={`relative ${tab === t ? 'text-white' : 'text-mist'}`}>{t}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="mt-5">
          {tab === 'Preview' && (
            <div className="card p-5">
              {profile.photos.length > 0 && (
                <div className="scrollbar-none -mx-5 mb-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
                  {profile.photos.map((src) => (
                    <img key={src} src={src} alt="" className="aspect-[3/4] w-[60%] shrink-0 snap-center rounded-3xl object-cover sm:w-[40%]" />
                  ))}
                </div>
              )}
              <ProfileDetails profile={profile} />
              <p className="mt-6 text-center text-xs text-mist">This is how others see you.</p>
            </div>
          )}

          {tab === 'Edit' && session && (
            <div className="space-y-6 pb-24">
              <Section title="Photos"><PhotoGrid uid={session.user.id} photos={d.photos} onChange={(photos) => set({ photos })} /></Section>
              <Section title="Basics"><BasicsFields d={d} set={set} /></Section>
              <Section title="Campus"><CampusFields d={d} set={set} /></Section>
              <Section title="Here for"><IntentFields d={d} set={set} /></Section>
              <Section title="Interests"><InterestFields d={d} set={set} /></Section>
              <Section title="About"><AboutFields d={d} set={set} /></Section>
              <div className="fixed inset-x-0 bottom-[calc(var(--safe-bottom)+96px)] z-30 flex justify-center px-4 lg:bottom-6 lg:left-72">
                <motion.button initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="btn-primary w-full max-w-md py-4 shadow-glow" onClick={save} disabled={busy}>
                  <Save size={18} /> {busy ? 'Saving…' : 'Save changes'}
                </motion.button>
              </div>
            </div>
          )}

          {tab === 'Settings' && (
            <div className="space-y-5">
              <div className="card divide-y divide-line px-5">
                <SettingRow title="Discreet mode" body="Tab shows “Study Planner”, previews and names hidden in chats, photos blurred in lists." checked={discreet} onChange={setDiscreet} />
                <SettingRow title="Blur my photos" body="Others see a blur until you connect." checked={profile.blur_photos} onChange={(v) => toggle({ blur_photos: v })} />
                {isPlus(profile) ? (
                  <SettingRow title="Stealth mode" body="Only people you’ve said yes to can find you in Discover." checked={profile.stealth} onChange={(v) => toggle({ stealth: v })} />
                ) : (
                  <Link to="/app/plus" className="flex items-center gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">Stealth mode <span className="chip ml-1 border-gold/30 bg-gold/10 py-0.5 text-[11px] text-gold"><Crown size={11} /> Plus</span></p>
                      <p className="mt-0.5 text-sm text-mist">Only people you’ve said yes to can find you in Discover.</p>
                    </div>
                    <span className="text-gold">→</span>
                  </Link>
                )}
                <SettingRow title="Sabbath mode" body="Pause Discover from Friday sunset to Saturday sunset." checked={profile.sabbath_mode} onChange={(v) => toggle({ sabbath_mode: v })} />
              </div>
              <NotificationsCard />
              <button onClick={() => setInstallOpen(true)} className="card flex w-full items-center gap-4 p-5 text-left hover:bg-white/[0.04]">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-iris/15 text-iris"><Smartphone size={20} /></span>
                <span className="flex-1">
                  <span className="block font-semibold">{standalone ? 'App installed' : 'Add to Home Screen'}</span>
                  <span className="text-sm text-mist">{standalone ? 'You’re using the dorcmeet app.' : 'Use dorcmeet like an app — choose the real or a disguised icon.'}</span>
                </span>
                <span className="text-iris">→</span>
              </button>
              <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
              <div className="card p-5">
                <p className="font-semibold">Quick Hide</p>
                <p className="mt-1 text-sm text-mist">
                  Double-tap the dorcmeet logo, tap the eye icon, or press <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-xs">Esc</kbd> to instantly switch to a plain study planner. To come back, press and hold the “Study Planner” title (or triple-tap it).
                </p>
              </div>
              {isAdmin && (
                <Link to="/admin" className="card flex items-center gap-4 border-gold/30 p-5 hover:bg-white/[0.04]">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/15 text-gold"><ShieldCheck size={20} /></span>
                  <span className="flex-1">
                    <span className="block font-semibold">Admin dashboard</span>
                    <span className="text-sm text-mist">Reports, users, hangouts and stats</span>
                  </span>
                  <span className="text-gold">→</span>
                </Link>
              )}
              <div className="card p-5 text-sm text-mist">
                Signed in as <span className="text-white">{session?.user.email}</span>
              </div>
              <button className="btn-ghost w-full text-ember" onClick={signOut}>
                <LogOut size={18} /> Sign out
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
    <section className="card p-5">
      <h2 className="h-display mb-4 text-2xl">{title}</h2>
      {children}
    </section>
  )
}

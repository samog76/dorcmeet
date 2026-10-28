import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Aurora } from '../components/Aurora'
import { LogoMark } from '../components/Logo'
import { PhotoGrid } from '../components/PhotoGrid'
import { SettingRow } from '../components/Switch'
import { AboutFields, BasicsFields, CampusFields, IntentFields, InterestFields, type Draft } from '../components/ProfileForm'
import { randomAlias } from '../lib/util'

const STEPS = [
  { title: 'The basics', sub: 'Just enough for people to say hi.' },
  { title: 'Your campus', sub: 'Find people on your floor of the library — or across campus.' },
  { title: 'What brings you here?', sub: 'Pick as many as you like. You can change this anytime.' },
  { title: 'Things you’re into', sub: 'Pick at least three.' },
  { title: 'Add a few photos', sub: 'Faces help. Blur them until you connect if you prefer.' },
  { title: 'A little about you', sub: 'Prompts make conversations easier to start.' },
]

export default function Onboarding() {
  const { profile, session, updateProfile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [busy, setBusy] = useState(false)
  const [d, setD] = useState<Draft>(() => ({
    first_name: profile?.first_name ?? '',
    alias: profile?.alias || randomAlias(),
    gender: profile?.gender ?? null,
    birth_year: profile?.birth_year ?? null,
    level: profile?.level ?? null,
    faculty: profile?.faculty ?? null,
    department: profile?.department ?? null,
    hall: profile?.hall ?? null,
    intents: profile?.intents?.length ? profile.intents : ['friends'],
    interested_in: profile?.interested_in ?? 'everyone',
    interests: profile?.interests ?? [],
    bio: profile?.bio ?? '',
    prompts: profile?.prompts ?? [],
    photos: profile?.photos ?? [],
    blur_photos: profile?.blur_photos ?? false,
  }))
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))

  const valid = [
    d.first_name.trim().length > 0 && !!d.gender && !!d.birth_year,
    !!d.level && !!d.faculty,
    d.intents.length > 0,
    d.interests.length >= 3,
    true,
    true,
  ][step]

  const next = async () => {
    setBusy(true)
    const last = step === STEPS.length - 1
    const { error } = await updateProfile({ ...d, first_name: d.first_name.trim(), alias: d.alias.trim(), ...(last ? { onboarded: true } : {}) })
    setBusy(false)
    if (error) return toast(error, 'error')
    if (last) {
      toast('Welcome to dorcmeet ✨', 'success')
      navigate('/app', { replace: true })
    } else {
      setDir(1)
      setStep(step + 1)
    }
  }

  return (
    <div className="noise relative flex min-h-dvh flex-col bg-ink">
      <Aurora intensity={0.7} />
      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-[calc(var(--safe-bottom)+20px)] pt-[calc(var(--safe-top)+16px)]">
        <div className="flex items-center gap-3">
          <button onClick={() => { setDir(-1); setStep(Math.max(0, step - 1)) }} disabled={step === 0} className="grid h-10 w-10 place-items-center rounded-full bg-white/5 disabled:opacity-0" aria-label="Back">
            <ArrowLeft size={18} />
          </button>
          <div className="flex flex-1 gap-1.5">
            {STEPS.map((_, i) => (
              <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <motion.div className="h-full bg-ember-grad" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.4, ease: 'easeOut' }} />
              </div>
            ))}
          </div>
          <LogoMark size={28} />
        </div>

        <div className="relative mt-8 flex-1">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -40 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Step {step + 1} of {STEPS.length}</p>
              <h1 className="h-display mt-2 text-4xl sm:text-5xl">{STEPS[step].title}</h1>
              <p className="mt-2 text-mist">{STEPS[step].sub}</p>
              <div className="mt-8">
                {step === 0 && <BasicsFields d={d} set={set} />}
                {step === 1 && <CampusFields d={d} set={set} />}
                {step === 2 && <IntentFields d={d} set={set} />}
                {step === 3 && <InterestFields d={d} set={set} />}
                {step === 4 && session && (
                  <div className="space-y-4">
                    <PhotoGrid uid={session.user.id} photos={d.photos} onChange={(photos) => set({ photos })} />
                    <div className="rounded-3xl border border-line bg-white/[0.03] px-4">
                      <SettingRow title="Blur until we connect" body="People see a soft blur until you both connect." checked={d.blur_photos} onChange={(v) => set({ blur_photos: v })} />
                    </div>
                  </div>
                )}
                {step === 5 && <AboutFields d={d} set={set} />}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="sticky bottom-0 mt-8 pt-4">
          <button className="btn-primary w-full py-4 text-base" disabled={!valid || busy} onClick={next}>
            {busy ? 'Saving…' : step === STEPS.length - 1 ? 'Start exploring' : step === 4 && d.photos.length === 0 ? 'Skip for now' : 'Continue'}
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}

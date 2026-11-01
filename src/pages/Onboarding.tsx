import { ArrowLeft, ArrowRight, CheckCircle, StarFour } from '@phosphor-icons/react'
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
import { CAMPUS_HALLS } from '../lib/campus'

const STEPS = [
  { title: 'The basics', sub: 'Just enough for people to say hi.' },
  { title: 'Your campus', sub: 'Main campus or Iperu — find people on your floor of the library, or across campus.' },
  { title: 'What brings you here?', sub: 'Pick as many as you like. You can change this anytime.' },
  { title: 'Things you’re into', sub: 'Pick at least three.' },
  { title: 'Add a few photos', sub: 'Profiles with a photo get more matches. It’s easier to say hi to a face than a letter.' },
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
    // accounts from before we asked: an Iperu hall means the Iperu campus
    campus: profile?.campus ?? (profile?.hall && [...CAMPUS_HALLS.iperu.male, ...CAMPUS_HALLS.iperu.female].includes(profile.hall) ? 'iperu' : null),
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
    !!d.campus && !!d.level && !!d.faculty,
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
      toast('Welcome to dorcmeet', 'success')
      navigate('/app', { replace: true })
    } else {
      setDir(1)
      setStep(step + 1)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-ink">
      <Aurora />
      <div className="relative z-10 mx-auto flex w-full max-w-[560px] flex-1 flex-col px-[22px] pb-[calc(var(--safe-bottom)+28px)] pt-[calc(var(--safe-top)+12px)]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { setDir(-1); setStep(Math.max(0, step - 1)) }}
            disabled={step === 0}
            className="grid h-[38px] w-[38px] place-items-center rounded-full text-dusk-300 transition hover:bg-cream/[0.07] active:scale-95 disabled:opacity-0"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex flex-1 gap-[5px]">
            {STEPS.map((_, i) => (
              <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-sm bg-dusk-800">
                <div className="h-full bg-ember shadow-[0_0_10px_#FF6B5B] transition-[width] duration-[600ms] ease-[cubic-bezier(.2,.9,.2,1)]" style={{ width: i <= step ? '100%' : '0%' }} />
              </div>
            ))}
          </div>
          <LogoMark size={24} animate={false} />
        </div>

        <div className="relative mt-[26px] flex-1">
          <div key={step} style={{ animation: `${dir > 0 ? 'stepInR' : 'stepInL'} .45s cubic-bezier(.2,.9,.2,1) both` }}>
            <p className="text-[10px] uppercase tracking-[0.12em] text-ember">Step {step + 1} of {STEPS.length}</p>
            <h2 className="mt-1.5 font-display text-[38px] font-normal leading-[1.02] tracking-[-0.01em]">{STEPS[step].title}</h2>
            <p className="mt-1.5 text-dusk-400">{STEPS[step].sub}</p>
            <div className={step === 3 ? 'mt-[18px]' : step >= 4 ? 'mt-[22px]' : 'mt-6'}>
              {step === 0 && <BasicsFields d={d} set={set} />}
              {step === 1 && <CampusFields d={d} set={set} />}
              {step === 2 && <IntentFields d={d} set={set} />}
              {step === 3 && <InterestFields d={d} set={set} />}
              {step === 4 && session && (
                <div className="flex flex-col gap-4">
                  {d.photos.length === 0 ? (
                    <div className="flex items-start gap-3 rounded-[14px] bg-[color-mix(in_srgb,#FF6B5B_9%,#2C1F21)] p-3.5 shadow-[inset_0_0_0_1px_#5E2620]">
                      <StarFour size={18} weight="fill" className="mt-0.5 shrink-0 text-ember" />
                      <p className="text-[13px] leading-snug text-ember-200">
                        <span className="font-semibold text-cream">Add a photo to get more matches.</span> People are more likely to say hi when they can see who they’re talking to. Shy? Turn on the blur below.
                      </p>
                    </div>
                  ) : (
                    <p className="flex items-center gap-2 text-[13px] text-mint"><CheckCircle size={16} weight="fill" /> Nice. Profiles with photos get more matches.</p>
                  )}
                  <PhotoGrid uid={session.user.id} photos={d.photos} onChange={(photos) => set({ photos })} />
                  <div className="rounded-card bg-surface px-3.5">
                    <SettingRow title="Blur until we connect" body="People see a soft blur until you both connect." checked={d.blur_photos} onChange={(v) => set({ blur_photos: v })} />
                  </div>
                </div>
              )}
              {step === 5 && <AboutFields d={d} set={set} />}
            </div>
          </div>
        </div>

        <div className="sticky bottom-[calc(var(--safe-bottom)+12px)] mt-4">
          <button className="btn-primary h-12 w-full text-[15px]" disabled={!valid || busy} onClick={next}>
            {busy ? 'Saving…' : step === STEPS.length - 1 ? 'Start exploring' : step === 4 && d.photos.length === 0 ? 'Skip for now' : 'Continue'}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

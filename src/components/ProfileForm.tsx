import { Buildings, CheckCircle, Circle, DiceFive, Scales } from '@phosphor-icons/react'
import type { Gender, Intent, Profile, Prompt } from '../lib/types'
import { CAMPUSES, INTENTS, INTERESTS, LEVELS, PROMPT_QUESTIONS, SCHOOLS, hallsFor, type CampusId } from '../lib/campus'
import { randomAlias } from '../lib/util'
import { motion } from 'framer-motion'
import { Glyph } from './Glyph'

export type Draft = Pick<
  Profile,
  'first_name' | 'alias' | 'gender' | 'birth_year' | 'level' | 'faculty' | 'department' | 'hall' | 'campus' | 'intents' | 'interested_in' | 'interests' | 'bio' | 'prompts' | 'photos' | 'blur_photos'
>

type SetDraft = (patch: Partial<Draft>) => void
const YEARS = Array.from({ length: 16 }, (_, i) => new Date().getFullYear() - 16 - i)

export function BasicsFields({ d, set }: { d: Draft; set: SetDraft }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className="label" htmlFor="fn">First name</label>
        <input id="fn" className="input h-11" value={d.first_name} onChange={(e) => set({ first_name: e.target.value })} placeholder="Your first name" maxLength={30} />
      </div>
      <div>
        <label className="label" htmlFor="alias">Alias — shown in discreet places</label>
        <div className="flex gap-2">
          <input id="alias" className="input h-11" value={d.alias} onChange={(e) => set({ alias: e.target.value })} placeholder="e.g. Quiet Owl" maxLength={30} />
          <motion.button type="button" whileTap={{ rotate: 180, scale: 0.9 }} onClick={() => set({ alias: randomAlias() })} className="btn-ghost h-11 w-11 shrink-0 p-0" aria-label="Random alias">
            <DiceFive size={18} />
          </motion.button>
        </div>
      </div>
      <div>
        <span className="label">I am a</span>
        <div className="grid grid-cols-2 gap-2.5">
          {(['male', 'female'] as Gender[]).map((g) => (
            <button key={g} type="button" onClick={() => set({ gender: g, hall: null })} className={`h-[54px] rounded-[14px] bg-surface font-medium transition-[box-shadow,color] duration-[250ms] active:scale-[.98] ${d.gender === g ? 'text-ember shadow-[inset_0_0_0_1px_#FF6B5B]' : 'text-cream shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}>
              {g === 'male' ? 'Guy' : 'Lady'}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="by">Birth year</label>
        <select id="by" className="input h-11" value={d.birth_year ?? ''} onChange={(e) => set({ birth_year: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Select</option>
          {YEARS.map((y) => (
            <option key={y} value={y} className="bg-night">{y}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

const CAMPUS_ICON = { main: Buildings, iperu: Scales }

/** Main campus or Iperu, as two cards. Shared by onboarding, Me > Edit and the one-time prompt. */
export function CampusPicker({ value, onPick }: { value: CampusId | null; onPick: (c: CampusId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Campus">
      {(Object.keys(CAMPUSES) as CampusId[]).map((c) => {
        const on = value === c
        const Icon = CAMPUS_ICON[c]
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(c)}
            className={`flex items-center gap-2.5 rounded-[14px] bg-surface px-3 py-3 text-left transition-[box-shadow,color] duration-[250ms] active:scale-[.98] ${on ? 'shadow-[inset_0_0_0_1px_#FF6B5B]' : 'shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}
          >
            <Icon size={22} weight={on ? 'fill' : 'regular'} className={`shrink-0 ${on ? 'text-ember' : 'text-dusk-400'}`} />
            <span className="min-w-0">
              <span className={`block font-medium ${on ? 'text-ember' : ''}`}>{CAMPUSES[c].name}</span>
              <span className="block truncate text-xs text-dusk-500">{CAMPUSES[c].town}{c === 'iperu' ? ' · Law' : ''}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function CampusFields({ d, set }: { d: Draft; set: SetDraft }) {
  const halls = hallsFor(d.campus, d.gender)
  const pickCampus = (c: CampusId) => set({ campus: c, hall: d.hall && hallsFor(c, d.gender).includes(d.hall) ? d.hall : null })
  return (
    <div className="flex flex-col gap-4">
      <div>
        <span className="label">Which campus are you on?</span>
        <CampusPicker value={d.campus} onPick={pickCampus} />
      </div>
      <div>
        <span className="label">Level</span>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map((l) => (
            <button key={l} type="button" onClick={() => set({ level: l })} className={`h-9 rounded-[14px] px-3.5 text-[13px] transition active:scale-95 ${d.level === l ? 'bg-gold/[0.14] text-ember shadow-[inset_0_0_0_1px_#FF6B5B]' : 'text-cream shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}>
              {l}L
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="school">School / College</label>
        <select id="school" className="input h-11" value={d.faculty ?? ''} onChange={(e) => set({ faculty: e.target.value || null })}>
          <option value="">Select</option>
          {SCHOOLS.map((s) => (
            <option key={s} value={s} className="bg-night">{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="dept">Course</label>
        <input id="dept" className="input h-11" value={d.department ?? ''} onChange={(e) => set({ department: e.target.value || null })} placeholder="e.g. Software Engineering" maxLength={50} />
      </div>
      <div>
        <label className="label" htmlFor="hall">Hall — optional</label>
        <select id="hall" className="input h-11" value={d.hall ?? ''} onChange={(e) => set({ hall: e.target.value || null })}>
          <option value="">Prefer not to say</option>
          {halls.map((h) => (
            <option key={h} value={h} className="bg-night">{h}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

export function IntentFields({ d, set }: { d: Draft; set: SetDraft }) {
  const toggle = (i: Intent) =>
    set({ intents: d.intents.includes(i) ? d.intents.filter((x) => x !== i) : [...d.intents, i] })
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2.5">
        {INTENTS.map((it, idx) => {
          const on = d.intents.includes(it.id)
          return (
            <motion.button
              key={it.id}
              type="button"
              initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ delay: idx * 0.06, duration: 0.5, ease: [0.2, 0.9, 0.2, 1] }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toggle(it.id)}
              className={`flex items-start gap-3 rounded-card p-3.5 text-left transition-[box-shadow,background-color] duration-300 ${on ? 'bg-[color-mix(in_srgb,#FF6B5B_10%,#2C1F21)] shadow-[inset_0_0_0_1px_#FF6B5B]' : 'bg-surface shadow-[inset_0_0_0_1px_#433632]'}`}
            >
              <Glyph e={it.emoji} size={22} weight={on ? 'fill' : 'regular'} className={`mt-px shrink-0 ${on ? 'text-ember' : 'text-dusk-400'}`} />
              <span className="flex-1">
                <span className={`block font-medium ${on ? 'text-ember' : ''}`}>{it.label}</span>
                <span className="text-[13px] text-dusk-500">{it.blurb}</span>
              </span>
              {on ? <CheckCircle size={18} weight="fill" className="shrink-0 text-ember" /> : <Circle size={18} className="shrink-0 text-dusk-400" />}
            </motion.button>
          )
        })}
      </div>
      {d.intents.includes('something_more') && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
          <span className="label">For “something more”, show me</span>
          <div className="flex flex-wrap gap-2">
            {([['male', 'Guys'], ['female', 'Ladies'], ['everyone', 'Everyone']] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => set({ interested_in: v })} className={`chip px-4 py-2 ${d.interested_in === v ? 'chip-on' : ''}`}>
                {l}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-dusk-500">Only people who chose “Quietly curious” see this side of you.</p>
        </motion.div>
      )}
    </div>
  )
}

export function InterestFields({ d, set }: { d: Draft; set: SetDraft }) {
  const toggle = (i: string) =>
    set({ interests: d.interests.includes(i) ? d.interests.filter((x) => x !== i) : d.interests.length >= 10 ? d.interests : [...d.interests, i] })
  return (
    <div>
      <p className="mb-3 text-[13px] text-dusk-500">{d.interests.length}/10 picked — we use these to surface people you’ll click with.</p>
      <div className="flex flex-wrap gap-[7px]">
        {INTERESTS.map((i, idx) => (
          <motion.button
            key={i}
            type="button"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.018, type: 'spring', stiffness: 380, damping: 18 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => toggle(i)}
            className={`h-8 rounded-2xl px-3 text-[13px] transition-[background,color,box-shadow] duration-[250ms] ${d.interests.includes(i) ? 'bg-ember-grad text-cocoa shadow-[inset_0_0_0_1px_#FF6B5B]' : 'text-dusk-200 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}
          >
            {i}
          </motion.button>
        ))}
      </div>
    </div>
  )
}

export function AboutFields({ d, set }: { d: Draft; set: SetDraft }) {
  const prompts: Prompt[] = [0, 1].map((i) => d.prompts[i] ?? { q: PROMPT_QUESTIONS[i], a: '' })
  const setPrompt = (i: number, patch: Partial<Prompt>) => {
    const next = prompts.map((p, j) => (j === i ? { ...p, ...patch } : p))
    set({ prompts: next })
  }
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="label" htmlFor="bio">Short bio</label>
        <textarea id="bio" className="input min-h-[90px] resize-none" value={d.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={240} placeholder="A little about you — keep a bit of mystery." />
        <p className="mt-1 text-right text-xs text-dusk-600">{d.bio.length}/240</p>
      </div>
      {prompts.map((p, i) => (
        <div key={i} className="rounded-card bg-surface p-3.5">
          <select className="w-full bg-transparent text-[10px] uppercase tracking-[0.1em] text-ember outline-none" value={p.q} onChange={(e) => setPrompt(i, { q: e.target.value })} aria-label="Prompt question">
            {PROMPT_QUESTIONS.map((q) => (
              <option key={q} value={q} className="bg-night normal-case">{q}</option>
            ))}
          </select>
          <textarea className="mt-1.5 w-full resize-none bg-transparent text-lg font-medium outline-none placeholder:text-dusk-600" rows={2} maxLength={120} value={p.a} onChange={(e) => setPrompt(i, { a: e.target.value })} placeholder="Your answer…" />
        </div>
      ))}
    </div>
  )
}

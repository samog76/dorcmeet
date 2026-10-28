import { Dices } from 'lucide-react'
import type { Gender, Intent, Profile, Prompt } from '../lib/types'
import { ALL_HALLS, HALLS, INTENTS, INTERESTS, LEVELS, PROMPT_QUESTIONS, SCHOOLS } from '../lib/campus'
import { randomAlias } from '../lib/util'
import { motion } from 'framer-motion'

export type Draft = Pick<
  Profile,
  'first_name' | 'alias' | 'gender' | 'birth_year' | 'level' | 'faculty' | 'department' | 'hall' | 'intents' | 'interested_in' | 'interests' | 'bio' | 'prompts' | 'photos' | 'blur_photos'
>

type SetDraft = (patch: Partial<Draft>) => void
const YEARS = Array.from({ length: 16 }, (_, i) => new Date().getFullYear() - 16 - i)

export function BasicsFields({ d, set }: { d: Draft; set: SetDraft }) {
  return (
    <div className="space-y-5">
      <div>
        <label className="label" htmlFor="fn">First name</label>
        <input id="fn" className="input" value={d.first_name} onChange={(e) => set({ first_name: e.target.value })} placeholder="Your first name" maxLength={30} />
      </div>
      <div>
        <label className="label" htmlFor="alias">Alias <span className="normal-case tracking-normal text-mist/70">— shown in discreet places</span></label>
        <div className="flex gap-2">
          <input id="alias" className="input" value={d.alias} onChange={(e) => set({ alias: e.target.value })} placeholder="e.g. Quiet Owl" maxLength={30} />
          <motion.button type="button" whileTap={{ rotate: 180, scale: 0.9 }} onClick={() => set({ alias: randomAlias() })} className="btn-ghost shrink-0 px-4" aria-label="Random alias">
            <Dices size={18} />
          </motion.button>
        </div>
      </div>
      <div>
        <span className="label">I am a</span>
        <div className="grid grid-cols-2 gap-3">
          {(['male', 'female'] as Gender[]).map((g) => (
            <button key={g} type="button" onClick={() => set({ gender: g, hall: null })} className={`rounded-2xl border px-4 py-4 font-semibold transition ${d.gender === g ? 'border-gold/60 bg-gold/10 text-gold' : 'border-line bg-white/[0.03] text-white/85 hover:bg-white/[0.06]'}`}>
              {g === 'male' ? 'Guy' : 'Lady'}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="by">Birth year</label>
        <select id="by" className="input" value={d.birth_year ?? ''} onChange={(e) => set({ birth_year: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Select</option>
          {YEARS.map((y) => (
            <option key={y} value={y} className="bg-night">{y}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

export function CampusFields({ d, set }: { d: Draft; set: SetDraft }) {
  const halls = d.gender ? [...HALLS[d.gender], 'Off-campus'] : ALL_HALLS
  return (
    <div className="space-y-5">
      <div>
        <span className="label">Level</span>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map((l) => (
            <button key={l} type="button" onClick={() => set({ level: l })} className={`chip px-4 py-2 ${d.level === l ? 'chip-on' : ''}`}>
              {l}L
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="school">School / College</label>
        <select id="school" className="input" value={d.faculty ?? ''} onChange={(e) => set({ faculty: e.target.value || null })}>
          <option value="">Select</option>
          {SCHOOLS.map((s) => (
            <option key={s} value={s} className="bg-night">{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="dept">Course</label>
        <input id="dept" className="input" value={d.department ?? ''} onChange={(e) => set({ department: e.target.value || null })} placeholder="e.g. Software Engineering" maxLength={50} />
      </div>
      <div>
        <label className="label" htmlFor="hall">Hall <span className="normal-case tracking-normal text-mist/70">— optional</span></label>
        <select id="hall" className="input" value={d.hall ?? ''} onChange={(e) => set({ hall: e.target.value || null })}>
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
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {INTENTS.map((it, idx) => {
          const on = d.intents.includes(it.id)
          return (
            <motion.button
              key={it.id}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => toggle(it.id)}
              className={`flex items-start gap-3 rounded-3xl border p-4 text-left transition ${on ? 'border-gold/60 bg-gold/10' : 'border-line bg-white/[0.03] hover:bg-white/[0.06]'}`}
            >
              <span className="text-2xl">{it.emoji}</span>
              <span>
                <span className={`block font-semibold ${on ? 'text-gold' : ''}`}>{it.label}</span>
                <span className="text-sm text-mist">{it.blurb}</span>
              </span>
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
          <p className="mt-2 text-xs text-mist">Only people who chose “Quietly curious” see this side of you.</p>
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
      <p className="mb-4 text-sm text-mist">{d.interests.length}/10 picked — we use these to surface people you’ll click with.</p>
      <div className="flex flex-wrap gap-2">
        {INTERESTS.map((i, idx) => (
          <motion.button
            key={i}
            type="button"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.015 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => toggle(i)}
            className={`chip px-4 py-2 ${d.interests.includes(i) ? 'chip-on' : 'hover:bg-white/[0.08]'}`}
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
    <div className="space-y-5">
      <div>
        <label className="label" htmlFor="bio">Short bio</label>
        <textarea id="bio" className="input min-h-[96px] resize-none" value={d.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={240} placeholder="A little about you — keep a bit of mystery." />
        <p className="mt-1 text-right text-xs text-mist">{d.bio.length}/240</p>
      </div>
      {prompts.map((p, i) => (
        <div key={i} className="rounded-3xl border border-line bg-white/[0.03] p-4">
          <select className="w-full bg-transparent text-xs font-semibold uppercase tracking-[0.14em] text-gold outline-none" value={p.q} onChange={(e) => setPrompt(i, { q: e.target.value })} aria-label="Prompt question">
            {PROMPT_QUESTIONS.map((q) => (
              <option key={q} value={q} className="bg-night normal-case">{q}</option>
            ))}
          </select>
          <textarea className="mt-2 w-full resize-none bg-transparent font-display text-xl outline-none placeholder:text-mist/50" rows={2} maxLength={120} value={p.a} onChange={(e) => setPrompt(i, { a: e.target.value })} placeholder="Your answer…" />
        </div>
      ))}
    </div>
  )
}

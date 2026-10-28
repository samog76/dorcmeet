import { BadgeCheck, BookOpen, Building2, GraduationCap } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Profile } from '../lib/types'
import { INTENTS } from '../lib/campus'
import { age } from '../lib/util'

/** The scrollable "about" half of a profile, shared by cards, sheets and previews. */
export function ProfileDetails({ profile, shared = [] }: { profile: Profile; shared?: string[] }) {
  const a = age(profile)
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <h3 className="h-display text-3xl">
            {profile.first_name || profile.alias}
            {a && <span className="ml-2 text-mist">{a}</span>}
          </h3>
          {profile.verified && <BadgeCheck className="text-iris" size={22} aria-label="Verified Babcock email" />}
        </div>
        {profile.alias && profile.first_name && <p className="text-sm italic text-mist">aka “{profile.alias}”</p>}
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        {profile.level && (
          <span className="chip"><GraduationCap size={14} /> {profile.level}L</span>
        )}
        {profile.faculty && (
          <span className="chip"><BookOpen size={14} /> {profile.department || profile.faculty}</span>
        )}
        {profile.hall && (
          <span className="chip"><Building2 size={14} /> {profile.hall}</span>
        )}
      </div>

      {profile.bio && <p className="text-[15px] leading-relaxed text-white/85">{profile.bio}</p>}

      <div className="flex flex-wrap gap-2">
        {profile.intents.map((i) => {
          const it = INTENTS.find((x) => x.id === i)
          return it ? (
            <span key={i} className="chip border-iris/30 bg-iris/10 text-iris">
              {it.emoji} {it.short}
            </span>
          ) : null
        })}
      </div>

      {profile.prompts.filter((p) => p.a).map((p, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="rounded-3xl border border-line bg-white/[0.03] p-4"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">{p.q}</p>
          <p className="mt-2 font-display text-2xl leading-snug">{p.a}</p>
        </motion.div>
      ))}

      {profile.interests.length > 0 && (
        <div>
          <p className="label">Into</p>
          <div className="flex flex-wrap gap-2">
            {profile.interests.map((i) => (
              <span key={i} className={`chip ${shared.includes(i) ? 'chip-on' : ''}`}>
                {i}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

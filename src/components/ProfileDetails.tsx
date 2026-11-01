import { BookOpen, Buildings, GraduationCap, MapPin, SealCheck } from '@phosphor-icons/react'
import type { Profile } from '../lib/types'
import { INTENTS } from '../lib/campus'
import { age } from '../lib/util'
import { Glyph } from './Glyph'
import { CatfishPanel } from './CatfishMeter'

/** The scrollable "about" half of a profile, shared by cards, sheets and previews. */
export function ProfileDetails({ profile, shared = [], meter = true }: { profile: Profile; shared?: string[]; meter?: boolean }) {
  const a = age(profile)
  const rise = (d: number) => ({ animation: `rise .5s ${d}s both` })
  return (
    <div>
      <div className="flex items-baseline gap-2" style={rise(0.15)}>
        <h3 className="font-display text-[44px] font-normal leading-[1.02] tracking-[-0.01em]">{profile.first_name || profile.alias}</h3>
        {a && <span className="text-[26px] text-dusk-500">{a}</span>}
        {profile.verified && <SealCheck className="shrink-0 self-center text-ember" size={20} weight="fill" aria-label="Verified Babcock email" />}
      </div>
      {profile.alias && profile.first_name && <p className="text-[13px] text-dusk-500" style={rise(0.2)}>aka “{profile.alias}”</p>}

      <div className="mt-3 flex flex-wrap gap-[5px]" style={rise(0.25)}>
        {profile.level && <span className="tag-neutral"><GraduationCap size={13} /> {profile.level}L</span>}
        {profile.faculty && <span className="tag-neutral"><BookOpen size={13} /> {profile.department || profile.faculty}</span>}
        {profile.hall && <span className="tag-neutral"><Buildings size={13} /> {profile.hall}</span>}
        {profile.campus === 'iperu' && <span className="tag-neutral"><MapPin size={13} /> Iperu campus</span>}
      </div>

      {meter && <div className="mt-3.5" style={rise(0.28)}><CatfishPanel id={profile.id} /></div>}

      {profile.bio && <p className="mt-3.5 text-[15px] leading-[1.55] text-dusk-200" style={rise(0.3)}>{profile.bio}</p>}

      {profile.intents.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-[5px]" style={rise(0.33)}>
          {profile.intents.map((i) => {
            const it = INTENTS.find((x) => x.id === i)
            return it ? (
              <span key={i} className="tag-outline"><Glyph e={it.emoji} size={13} /> {it.short}</span>
            ) : null
          })}
        </div>
      )}

      {profile.prompts.filter((p) => p.a).map((p, i) => (
        <div key={i} className="mt-3.5 rounded-card bg-surface p-4" style={rise(0.38 + i * 0.05)}>
          <p className="text-[10px] uppercase tracking-[0.1em] text-ember">{p.q}</p>
          <p className="mt-1.5 text-xl font-medium leading-[1.3]">{p.a}</p>
        </div>
      ))}

      {profile.interests.length > 0 && (
        <div style={rise(0.45)}>
          <p className="mb-2 mt-4 text-[10px] uppercase tracking-[0.12em] text-dusk-500">Into</p>
          <div className="flex flex-wrap gap-[5px]">
            {profile.interests.map((i) => (
              <span key={i} className={shared.includes(i) ? 'tag-gold px-[11px]' : 'tag-neutral'}>{i}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

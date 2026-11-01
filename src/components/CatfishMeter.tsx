import { CheckCircle, ShieldCheck, Warning, WarningCircle } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { LEVEL } from '../lib/catfish'
import { useCatfish } from '../hooks/useCatfish'

const Icon = { low: ShieldCheck, medium: WarningCircle, high: Warning }

/** Small pill for Discover cards. */
export function CatfishChip({ id }: { id: string }) {
  const m = useCatfish(id)
  if (!m) return null
  const L = LEVEL[m.level]
  const I = Icon[m.level]
  return (
    <span className={`inline-flex items-center gap-[5px] rounded-full bg-ink/45 px-[10px] py-1 text-xs font-medium backdrop-blur ${L.tone} ${L.ring}`}>
      <I size={13} weight="fill" /> Catfish: {L.short}
      {!!m.warnings && <span className="ml-0.5 border-l border-cream/20 pl-[6px] text-ember">{m.warnings} warning{m.warnings === 1 ? '' : 's'}</span>}
    </span>
  )
}

/** The full meter with its reasons. `own` turns it into tips for improving your own profile. */
export function CatfishPanel({ id, own = false, onFix }: { id: string; own?: boolean; onFix?: () => void }) {
  const m = useCatfish(id, own)
  if (!m) return null
  const L = LEVEL[m.level]
  const I = Icon[m.level]
  const against = m.reasons.filter((r) => r.startsWith('-')).map((r) => r.slice(1))
  const forThem = m.reasons.filter((r) => r.startsWith('+')).map((r) => r.slice(1))
  return (
    <div className={`rounded-card p-4 ${L.bg} ${L.ring}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-dusk-400">{own ? 'Your catfish meter' : 'Catfish meter'}</p>
        <span className={`flex items-center gap-1.5 text-[13px] font-semibold ${L.tone}`}><I size={15} weight="fill" /> {L.label}</span>
      </div>
      {!!m.warnings && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ember/15 px-2.5 py-1 text-[12px] font-semibold text-ember">
          <Warning size={13} weight="fill" /> {m.warnings} warning{m.warnings === 1 ? '' : 's'} from the dorcmeet team
        </p>
      )}
      {/* the bar fills with risk: full is high */}
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-cream/10">
        <div className={`h-full rounded-full ${L.bar}`} style={{ width: `${Math.max(6, 100 - m.score)}%`, transition: 'width .6s cubic-bezier(.2,.9,.2,1)' }} />
      </div>
      <ul className="mt-3 space-y-1 text-[13px]">
        {forThem.map((r) => <li key={r} className="flex items-center gap-2 text-dusk-300"><CheckCircle size={14} weight="fill" className="shrink-0 text-mint" /> {r}</li>)}
        {against.map((r) => <li key={r} className="flex items-center gap-2 text-dusk-300"><WarningCircle size={14} weight="fill" className={`shrink-0 ${m.level === 'low' ? 'text-gold' : L.tone}`} /> {r}</li>)}
      </ul>
      {own && against.length > 0 && (
        <p className="mt-3 text-[12.5px] leading-snug text-dusk-400">
          Everyone sees this on your profile. Fix what’s missing in{' '}
          {onFix ? <button type="button" onClick={onFix} className="font-medium text-ember">Edit</button> : <Link to="/app/me" className="font-medium text-ember">Me → Edit</Link>}{' '}
          to lower your risk and get more matches.
        </p>
      )}
      {!own && m.level === 'high' && <p className="mt-3 text-[12.5px] leading-snug text-dusk-400">Take it slow: meet in public spots, and report anything that feels off.</p>}
    </div>
  )
}

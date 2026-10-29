import { motion } from 'framer-motion'
import { MapPin } from '@phosphor-icons/react'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { CAMPUS_TIPS, ICEBREAKERS, SPOTS } from '../lib/campus'
import { isSabbath } from '../lib/sabbath'
import { Spinner } from '../components/Spinner'
import { PageHeader } from '../components/PageHeader'
import { Glyph } from '../components/Glyph'

const CampusMap3D = lazy(() => import('../components/CampusMap3D').then((m) => ({ default: m.CampusMap3D })))
const SPOT_IDS = SPOTS.map((s) => s.id)

export default function Guide() {
  const sabbath = isSabbath()
  const today = ICEBREAKERS[new Date().getDate() % ICEBREAKERS.length]
  return (
    <div className="page max-w-4xl">
      <PageHeader title="Campus guide" sub="Meeting people at Babcock — the subtle, sensible way." />

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden p-5">
          <div className="absolute inset-0 bg-gradient-to-br from-gold/15 to-transparent" />
          <p className="relative mb-1.5 text-[10px] uppercase tracking-[0.12em] text-ember">Icebreaker of the day</p>
          <p className="h-display relative text-3xl leading-tight">{today}</p>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="card relative overflow-hidden p-5">
          <div className="absolute inset-0 bg-gradient-to-br from-ember/15 to-transparent" />
          <p className="relative mb-1.5 text-[10px] uppercase tracking-[0.12em] text-ember">Right now</p>
          <p className="h-display relative text-3xl leading-tight">{sabbath ? 'Happy Sabbath' : 'Regular campus hours'}</p>
          <p className="relative mt-1 text-sm text-mist">{sabbath ? 'Discover rests until Saturday sunset. A good day for real-life conversations.' : 'Sabbath begins Friday at sunset.'}</p>
        </motion.div>
      </div>

      <h2 className="h-display mt-10 text-[28px] leading-[1.02]">Good to know</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CAMPUS_TIPS.map((t, i) => (
          <motion.div key={t.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 3) * 0.06 }} whileHover={{ y: -4 }} className="card p-5">
            <span className="grid h-[38px] w-[38px] place-items-center rounded-[14px] bg-ember/[0.07] text-ember shadow-[inset_0_0_0_1px_#5E2620]"><Glyph e={t.emoji} size={19} /></span>
            <h3 className="mt-3 font-medium">{t.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-mist">{t.body}</p>
          </motion.div>
        ))}
      </div>

      <h2 className="h-display mt-10 text-[28px] leading-[1.02]">Safe meet spots</h2>
      <p className="text-sm text-mist">Busy, public, and completely normal places to be seen with a coursemate.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <ul className="space-y-2">
          {SPOTS.map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }} className="card flex items-center gap-4 p-4">
              <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-dusk-900 text-ember-300"><Glyph e={s.emoji} size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-mist">{s.hint}</p>
              </div>
              <Link to="/app/map" className="grid h-9 w-9 place-items-center rounded-full text-mist hover:bg-cream/5 hover:text-ember" aria-label={`See ${s.name} on the campus map`}>
                <MapPin size={18} />
              </Link>
            </motion.li>
          ))}
        </ul>
        <div className="card h-80 overflow-hidden lg:h-auto lg:min-h-[420px]">
          <Suspense fallback={<Spinner />}>
            <CampusMap3D className="relative h-full w-full" hot={SPOT_IDS} />
          </Suspense>
        </div>
      </div>

      <p className="mt-10 pb-6 text-center text-xs text-mist/70">
        dorcmeet is an independent student project, not affiliated with Babcock University. The Student Handbook still applies — be wise, be kind.
        <br />
        Need help? <a href="mailto:support@dorcmeet.com" className="text-mist underline-offset-2 hover:text-cream hover:underline">support@dorcmeet.com</a>
      </p>
    </div>
  )
}

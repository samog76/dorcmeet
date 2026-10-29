import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, EyeOff, Heart, MapPin, MessageCircle, Phone, ShieldCheck, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Aurora } from '../components/Aurora'
import { LogoMark, Wordmark } from '../components/Logo'

const FLOATERS = [
  { text: '📚 Study buddy', x: '-8%', y: '12%', d: 0 },
  { text: '🕊️ Vespers together?', x: '70%', y: '6%', d: 0.6 },
  { text: '🤫 Secret crush', x: '76%', y: '62%', d: 1.2 },
  { text: '📍 12 m away', x: '-12%', y: '70%', d: 1.8 },
]

const FEATURES = [
  { icon: EyeOff, title: 'Discreet by design', body: 'Aliases, blurred photos until you connect, and a one-tap disguise that turns the app into a study planner.', tint: 'from-iris/30' },
  { icon: Heart, title: 'Secret crush', body: 'Hold up to three secret crushes. Nobody finds out — unless it’s mutual.', tint: 'from-ember/30' },
  { icon: MapPin, title: 'Precision Find', body: 'Meeting at the library? A live compass points you to each other, metre by metre. Only while you both allow it.', tint: 'from-gold/30' },
  { icon: Phone, title: 'Chat, voice & video', body: 'Real-time messages, typing indicators, and peer-to-peer calls without swapping numbers.', tint: 'from-mint/25' },
  { icon: UsersRound, title: 'Hangouts', body: 'Study jams, food runs, fellowship circles. A normal reason to meet new people in public.', tint: 'from-iris/30' },
  { icon: ShieldCheck, title: 'Safe & respectful', body: 'Babcock emails only, verified by code. Block & report anywhere, public meet spots, Sabbath-aware by default.', tint: 'from-mint/25' },
]

function PhoneMock() {
  const cards = [
    { name: 'Tomi', meta: '300L · Software Eng', hue: 12, tag: '📚 Study' },
    { name: 'Ada', meta: '200L · Nursing', hue: 265, tag: '🕊️ Fellowship' },
    { name: 'Dami', meta: '400L · Law', hue: 38, tag: '🤝 Friends' },
  ]
  return (
    <div className="relative mx-auto h-[520px] w-[280px] rounded-[3rem] border border-white/10 bg-night p-3 shadow-card sm:h-[580px] sm:w-[300px]">
      <div className="absolute left-1/2 top-3 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" />
      <div className="relative h-full w-full overflow-hidden rounded-[2.4rem] bg-ink">
        {cards.map((c, i) => (
          <motion.div
            key={c.name}
            className="absolute inset-x-3 bottom-20 top-12 overflow-hidden rounded-[1.8rem] border border-line"
            style={{ background: `radial-gradient(120% 90% at 30% 15%, hsl(${c.hue} 75% 58%), hsl(${(c.hue + 50) % 360} 60% 18%) 75%)`, zIndex: 3 - i }}
            initial={{ y: 40 + i * 12, scale: 1 - i * 0.05, opacity: 0 }}
            animate={
              i === 0
                ? { x: [0, 0, 260, 0, 0], rotate: [0, 0, 18, 0, 0], opacity: [1, 1, 0, 0, 1], scale: [1, 1, 1, 0.94, 1], y: 0 }
                : { y: i * 12, scale: 1 - i * 0.05, opacity: 1 }
            }
            transition={i === 0 ? { duration: 5, times: [0, 0.45, 0.6, 0.61, 1], repeat: Infinity, delay: 1 } : { delay: 0.3 + i * 0.15 }}
          >
            <div className={`absolute inset-x-0 top-[18%] text-center font-display text-[7rem] leading-none text-white/90 ${i === 0 ? '' : 'opacity-0'}`}>{c.name[0]}</div>
            <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4 pt-16 ${i === 0 ? '' : 'opacity-0'}`}>
              <p className="font-display text-3xl">{c.name}</p>
              <p className="text-xs text-white/70">{c.meta}</p>
              <span className="chip mt-2 bg-black/30 py-1 text-xs">{c.tag}</span>
            </div>
          </motion.div>
        ))}
        <div className="absolute inset-x-0 bottom-4 z-10 flex items-center justify-center gap-4">
          {['✕', '🤫', '♥'].map((s, i) => (
            <motion.div
              key={s}
              className={`grid place-items-center rounded-full border border-line bg-night/90 backdrop-blur ${i === 1 ? 'h-11 w-11 text-base' : 'h-13 w-13 text-xl'}`}
              style={{ width: i === 1 ? 44 : 52, height: i === 1 ? 44 : 52, color: i === 2 ? '#4FE3C1' : i === 0 ? '#A9A3C2' : undefined }}
              animate={i === 2 ? { scale: [1, 1, 1.2, 1, 1] } : undefined}
              transition={{ duration: 5, times: [0, 0.4, 0.48, 0.56, 1], repeat: Infinity, delay: 1 }}
            >
              {s}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const { scrollYProgress } = useScroll()
  const heroY = useTransform(scrollYProgress, [0, 0.3], [0, -80])
  const heroOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0.2])

  return (
    <div className="noise relative min-h-dvh overflow-x-hidden bg-ink">
      <Aurora />
      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-5 pt-[calc(var(--safe-top)+20px)] sm:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <LogoMark size={32} />
          <Wordmark />
        </Link>
        <Link to="/auth" className="btn-ghost px-4 py-2 text-sm">
          Sign in
        </Link>
      </header>

      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
        <motion.div style={{ y: heroY, opacity: heroOpacity }}>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="chip mb-6 border-gold/30 bg-gold/10 text-gold"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" /> Made for Babcock University
          </motion.p>
          <h1 className="h-display text-[3.4rem] leading-[0.95] sm:text-7xl lg:text-[5.6rem]">
            {['Meet', 'people,'].map((w, i) => (
              <motion.span key={w} className="mr-4 inline-block" initial={{ opacity: 0, y: 40, rotate: 4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.1 + i * 0.1, type: 'spring', stiffness: 120, damping: 16 }}>
                {w}
              </motion.span>
            ))}
            <br />
            <motion.span className="inline-block italic text-grad" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, type: 'spring', stiffness: 120, damping: 16 }}>
              quietly.
            </motion.span>
          </h1>
          <motion.p className="mt-6 max-w-lg text-lg leading-relaxed text-mist" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }}>
            Friends outside your hall, a study buddy for the library, someone to sit with at vespers — and maybe something more. Subtle, safe, and only for Babcockians.
          </motion.p>
          <motion.div className="mt-9 flex flex-wrap gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
            <Link to="/auth" className="btn-primary px-7 py-4 text-base">
              Get started <ArrowRight size={18} />
            </Link>
            <Link to="/auth" className="btn-ghost px-7 py-4 text-base">
              I have an account
            </Link>
          </motion.div>
          <motion.div className="mt-10 flex items-center gap-6 text-sm text-mist" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            <span className="flex items-center gap-2"><EyeOff size={16} className="text-iris" /> Quick hide</span>
            <span className="flex items-center gap-2"><ShieldCheck size={16} className="text-mint" /> Verified students</span>
            <span className="hidden items-center gap-2 sm:flex"><MessageCircle size={16} className="text-gold" /> No numbers needed</span>
          </motion.div>
        </motion.div>

        <motion.div className="relative" initial={{ opacity: 0, scale: 0.92, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.25, type: 'spring', stiffness: 80, damping: 16 }}>
          <PhoneMock />
          {FLOATERS.map((f) => (
            <motion.div
              key={f.text}
              className="glass absolute hidden whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-card sm:block"
              style={{ left: f.x, top: f.y }}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
              transition={{ opacity: { delay: 0.8 + f.d * 0.3 }, scale: { delay: 0.8 + f.d * 0.3 }, y: { duration: 4, repeat: Infinity, delay: f.d } }}
            >
              {f.text}
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* features */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <motion.h2 className="h-display max-w-2xl text-4xl sm:text-5xl" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          Campus life is loud. <span className="italic text-mist">Your connections don’t have to be.</span>
        </motion.h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: (i % 3) * 0.08, type: 'spring', stiffness: 120, damping: 18 }}
              whileHover={{ y: -6 }}
              className={`group relative overflow-hidden rounded-[2rem] border border-line bg-gradient-to-br ${f.tint} to-transparent p-6`}
            >
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-line bg-ink/60">
                <f.icon size={22} />
              </div>
              <h3 className="h-display mt-5 text-2xl">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-mist">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* radar band */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="grid items-center gap-10 overflow-hidden rounded-[2.5rem] border border-line bg-surface/70 p-8 sm:p-12 lg:grid-cols-2"
        >
          <div>
            <p className="label text-gold">Precision Find</p>
            <h3 className="h-display text-4xl sm:text-5xl">“I’m by the library entrance.” <span className="italic text-mist">Which one?</span></h3>
            <p className="mt-4 text-mist">
              Open Find together and a live compass guides you through the crowd — distance in metres, a gentle buzz as you get closer, and a screen flash so you can spot each other.
            </p>
          </div>
          <div className="relative mx-auto grid aspect-square w-full max-w-xs place-items-center">
            {[0, 1, 2, 3].map((i) => (
              <motion.span key={i} className="absolute rounded-full border border-gold/30" style={{ width: '100%', height: '100%' }} animate={{ scale: [0.2, 1], opacity: [0.8, 0] }} transition={{ duration: 3.2, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }} />
            ))}
            <motion.div className="absolute h-1/2 w-1/2 origin-bottom-right" style={{ right: '50%', bottom: '50%', background: 'conic-gradient(from 270deg at 100% 100%, transparent 0deg, rgba(255,181,71,.25) 70deg, transparent 90deg)' }} animate={{ rotate: 360 }} transition={{ duration: 4, repeat: Infinity, ease: 'linear' }} />
            <div className="relative grid h-16 w-16 place-items-center rounded-full bg-ember-grad shadow-glow">
              <MapPin className="text-ink" />
            </div>
            <motion.span className="absolute h-4 w-4 rounded-full bg-iris shadow-[0_0_20px_#8B7CFF]" animate={{ x: [60, 40, 20], y: [-70, -45, -25] }} transition={{ duration: 6, repeat: Infinity, repeatType: 'reverse' }} />
          </div>
        </motion.div>
      </section>

      <section className="relative z-10 mx-auto max-w-3xl px-5 pb-28 text-center sm:px-8">
        <motion.h2 className="h-display text-5xl sm:text-6xl" initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
          Your people are <span className="italic text-grad">already here.</span>
        </motion.h2>
        <Link to="/auth" className="btn-primary mt-8 px-8 py-4 text-base">
          Join dorcmeet <ArrowRight size={18} />
        </Link>
        <p className="mt-10 text-xs text-mist/70">
          dorcmeet is an independent student project and is not affiliated with or endorsed by Babcock University. Please keep to the Student Handbook.
        </p>
        <p className="mt-3 text-xs text-mist/70">
          Questions, payments or safety concerns: <a href="mailto:support@dorcmeet.com" className="text-mist underline-offset-2 hover:text-white hover:underline">support@dorcmeet.com</a>
        </p>
      </section>
    </div>
  )
}

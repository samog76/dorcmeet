import { motion } from 'framer-motion'
import { ArrowRight, Bird, Books, ChatCircle, EyeSlash, MapPin, NavigationArrow, Phone, SealCheck, ShieldCheck, StarFour, UsersThree } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Aurora } from '../components/Aurora'
import { LogoMark, Wordmark } from '../components/Logo'

const FEATURES = [
  { icon: EyeSlash, title: 'Discreet by design', body: 'Aliases, blurred photos until you connect, and a one-tap disguise that turns the app into a study planner.' },
  { icon: StarFour, title: 'Secret crush', body: 'Hold up to three secret crushes. Nobody finds out — unless it’s mutual.' },
  { icon: MapPin, title: 'Precision Find', body: 'Meeting at the library? A live compass points you to each other, metre by metre. Only while you both allow it.' },
  { icon: Phone, title: 'Chat, voice & video', body: 'Real-time messages, typing indicators, and peer-to-peer calls without swapping numbers.' },
  { icon: UsersThree, title: 'Hangouts', body: 'Study jams, food runs, fellowship circles. A normal reason to meet new people in public.' },
  { icon: ShieldCheck, title: 'Safe & respectful', body: 'Babcock emails only, verified by code. Block & report anywhere, public meet spots, Sabbath-aware by default.' },
]

const scrollTimelines = typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline: view()')

/** Rises into view as you scroll: CSS scroll timeline where supported, Framer whileInView otherwise. */
function ScrollRise({ children, className = '' }: { children: ReactNode; className?: string }) {
  if (scrollTimelines) return <div className={`sd-rise ${className}`}>{children}</div>
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18, filter: 'blur(4px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.6, ease: [0.2, 0.9, 0.2, 1] }}>
      {children}
    </motion.div>
  )
}

const FLOATERS = [
  { icon: Books, text: 'Study buddy', pos: 'left-[4%] top-[18%]', delay: 1.1, float: 5, accent: false },
  { icon: Bird, text: 'Vespers together?', pos: 'right-[2%] top-[8%]', delay: 1.25, float: 6, accent: false },
  { icon: StarFour, text: 'Secret crush', pos: 'right-[6%] bottom-[14%]', delay: 1.4, float: 5.5, accent: true },
  { icon: MapPin, text: '12 m away', pos: 'left-[8%] bottom-[8%]', delay: 1.55, float: 4.8, accent: false },
]

export default function Landing() {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-ink">
      <Aurora />
      <header className="relative z-20 mx-auto flex max-w-[1080px] items-center justify-between px-[22px] pb-4 pt-[calc(var(--safe-top)+16px)]">
        <Link to="/" className="flex items-center gap-[9px]">
          <LogoMark size={28} animate={false} />
          <Wordmark className="text-[27px]" />
        </Link>
        <Link to="/auth" className="btn-ghost">Sign in</Link>
      </header>

      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-[1080px] grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-center gap-9 px-[22px] pb-10 pt-7">
        <div>
          <span className="inline-flex animate-[rise_.6s_.05s_both] items-center gap-[7px] rounded-full px-[11px] py-1 text-xs font-medium text-gold shadow-[inset_0_0_0_1px_rgba(255,181,71,.5)]">
            <span className="h-1.5 w-1.5 rounded-full bg-ember shadow-[0_0_8px_#FF6B5B]" style={{ animation: 'breathe 1.8s infinite' }} />
            Made for Babcock University
          </span>
          <h1 className="mt-[22px] font-display text-[68px] font-normal leading-[0.92] tracking-[-0.02em]">
            <span className="block overflow-hidden pb-1">
              <span className="block" style={{ animation: 'riseMask .9s .12s cubic-bezier(.2,.9,.2,1) both' }}>Meet people,</span>
            </span>
            <span className="block overflow-hidden pb-1.5">
              <span className="text-grad block" style={{ animation: 'riseMask .9s .24s cubic-bezier(.2,.9,.2,1) both' }}>quietly.</span>
            </span>
          </h1>
          <p className="mt-[18px] text-base leading-[1.6] text-dusk-300 [text-wrap:pretty]" style={{ animation: 'rise .7s .45s both' }}>
            Friends outside your hall, a study buddy for the library, someone to sit with at vespers — and maybe something more. Subtle, safe, and only for Babcockians.
          </p>
          <div className="mt-[26px] flex flex-wrap gap-2.5" style={{ animation: 'rise .7s .55s both' }}>
            <Link to="/auth?mode=signup" className="btn-primary h-11 px-5 text-[15px] shadow-[0_0_32px_-10px_#FF6B5B]">
              Get started <ArrowRight size={16} />
            </Link>
            <Link to="/auth" className="btn-ghost h-11 px-[18px] text-[15px]">I have an account</Link>
          </div>
          <div className="mt-[26px] flex flex-wrap gap-[18px] text-[13px] text-dusk-400" style={{ animation: 'fadeIn .8s .75s both' }}>
            <span className="flex items-center gap-1.5"><EyeSlash size={16} className="text-ember" />Quick hide</span>
            <span className="flex items-center gap-1.5"><SealCheck size={16} className="text-ember" />Verified students</span>
            <span className="flex items-center gap-1.5"><ChatCircle size={16} className="text-ember" />No numbers needed</span>
          </div>
        </div>

        {/* the logo's two rings, drawn large: two people, one overlap */}
        <div className="relative grid h-[300px] place-items-center">
          <div className="absolute h-[280px] w-[280px] rounded-full bg-[radial-gradient(circle,rgba(255,107,91,.22),transparent_65%)]" style={{ animation: 'breathe 4s infinite' }} />
          <svg width="300" height="220" viewBox="0 0 300 220" className="relative overflow-visible" aria-hidden>
            <circle cx="112" cy="110" r="76" fill="none" stroke="#FF6B5B" strokeWidth="3" style={{ animation: 'ringL 1.4s .3s cubic-bezier(.2,.9,.2,1) both' }} />
            <circle cx="188" cy="110" r="76" fill="none" stroke="#FFB547" strokeWidth="3" opacity=".85" style={{ animation: 'ringR 1.4s .3s cubic-bezier(.2,.9,.2,1) both' }} />
          </svg>
          {FLOATERS.map(({ icon: I, text, pos, delay, float, accent }) => (
            <span
              key={text}
              className={`absolute ${pos} inline-flex items-center gap-1.5 rounded-full px-[11px] py-1 text-xs font-medium ${accent ? 'bg-gold/15 text-gold-300 shadow-[inset_0_0_0_1px_rgba(255,181,71,.35)]' : 'bg-cream/[0.08] text-dusk-200 shadow-[inset_0_0_0_1px_rgba(255,236,220,.1)]'}`}
              style={{ animation: `rise .6s ${delay}s both, float ${float}s ${delay + 0.6}s ease-in-out infinite` }}
            >
              <I size={13} weight={accent ? 'fill' : 'regular'} />
              {text}
            </span>
          ))}
        </div>
      </section>

      {/* why */}
      <section className="relative z-10 mx-auto max-w-[1080px] px-[22px] pb-5 pt-[30px]">
        <ScrollRise>
          <h2 className="max-w-[560px] font-display text-[28px] font-normal leading-[1.02] tracking-[-0.02em] [text-wrap:pretty]">
            Campus life is loud. <span className="text-dusk-500">Your connections don’t have to be.</span>
          </h2>
        </ScrollRise>
        <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-x-8 gap-y-[26px]">
          {FEATURES.map(({ icon: I, title, body }) => (
            <ScrollRise key={title} className="flex gap-3.5">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[14px] bg-ember/[0.07] text-ember shadow-[inset_0_0_0_1px_#5E2620]">
                <I size={19} />
              </span>
              <div>
                <h5 className="mb-1 text-base font-semibold">{title}</h5>
                <p className="text-[13.5px] leading-[1.55] text-dusk-400">{body}</p>
              </div>
            </ScrollRise>
          ))}
        </div>
      </section>

      {/* Precision Find band */}
      <section className="relative z-10 mt-10 bg-[radial-gradient(90%_120%_at_85%_50%,#B8442F,#6A2420_70%)] px-[22px] py-10">
        <div className="mx-auto grid max-w-[1080px] grid-cols-[repeat(auto-fit,minmax(260px,1fr))] items-center gap-[30px]">
          <ScrollRise>
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-ember-300">Precision Find</p>
            <h3 className="font-display text-[26px] font-normal leading-[1.02] tracking-[-0.02em]">
              “I’m by the library entrance.” <span className="text-ember-300">Which one?</span>
            </h3>
            <p className="mt-3 text-sm text-dusk-300">
              Open Find together and a live compass guides you through the crowd — distance in metres, a gentle buzz as you get closer, and a screen flash so you can spot each other.
            </p>
          </ScrollRise>
          <div className="relative grid h-[220px] place-items-center" aria-hidden>
            {[0, 1.06, 2.13].map((d) => (
              <span key={d} className="absolute h-[220px] w-[220px] rounded-full border border-ember-300" style={{ animation: `ringPulse 3.2s ${d}s infinite ease-out` }} />
            ))}
            <span className="absolute h-[220px] w-[220px] rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgba(255,183,159,.3)_60deg,transparent_80deg)]" style={{ animation: 'spin 4s linear infinite' }} />
            <span className="relative grid h-14 w-14 place-items-center rounded-full bg-section text-ember-200 shadow-[0_0_0_1px_#FFB79F,0_0_30px_#FF6B5B]">
              <NavigationArrow size={24} weight="fill" className="rotate-45" />
            </span>
          </div>
        </div>
      </section>

      {/* join */}
      <section className="relative z-10 mx-auto max-w-[720px] px-[22px] pb-[60px] pt-[54px]">
        <ScrollRise>
          <h2 className="font-display text-4xl font-normal leading-[1.02] tracking-[-0.01em]">
            Your people are <span className="text-grad">already here.</span>
          </h2>
        </ScrollRise>
        <Link to="/auth?mode=signup" className="btn-primary mt-5 h-11 px-5 text-[15px]">
          Join dorcmeet <ArrowRight size={16} />
        </Link>
        <p data-nosnippet className="mt-[34px] text-[11px] leading-relaxed text-dusk-600">
          dorcmeet is an independent student project and is not affiliated with or endorsed by Babcock University. Please keep to the Student Handbook.
        </p>
        <p className="mt-2 text-[11px] text-dusk-600">
          Questions, payments or safety concerns: <a href="mailto:support@dorcmeet.com" className="text-dusk-400 underline-offset-2 hover:text-cream hover:underline">support@dorcmeet.com</a>
        </p>
      </section>
    </div>
  )
}

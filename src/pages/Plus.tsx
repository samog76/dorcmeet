import { AnimatePresence, motion } from 'framer-motion'
import { Check, Crown, EyeOff, Filter, Heart, Loader2, RotateCcw, Sparkles, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { FREE_CRUSHES, FREE_DAILY_SWIPES, PLUS_CRUSHES, isPlus, loadPlans, naira, paymentsReady, startCheckout, verifyPayment, type Plan } from '../lib/plus'

const PERKS = [
  { icon: Heart, title: 'See who wants to connect', body: 'Skip the guessing — see everyone who already said yes to you.' },
  { icon: Sparkles, title: `${PLUS_CRUSHES} secret crushes`, body: `Up from ${FREE_CRUSHES}. Plus hints like “a 300L in your faculty has a crush on you”.` },
  { icon: Zap, title: 'Unlimited Discover', body: `No daily cap. Free accounts see ${FREE_DAILY_SWIPES} people a day.` },
  { icon: RotateCcw, title: 'Undo “Not now”', body: 'Swiped too fast? Bring them back.' },
  { icon: Filter, title: 'Filters', body: 'Level, school, hall and interests.' },
  { icon: EyeOff, title: 'Stealth mode', body: 'Only people you’ve connected with can find you in Discover.' },
]

type ReturnState = { kind: 'checking' } | { kind: 'success'; until: string | null } | { kind: 'pending'; reference: string } | { kind: 'error'; message: string; reference: string }

export default function Plus() {
  const { profile, refreshProfile } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [plans, setPlans] = useState<Plan[]>([])
  const [ready, setReady] = useState<boolean | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [ret, setRet] = useState<ReturnState | null>(null)
  const active = isPlus(profile)

  useEffect(() => {
    loadPlans().then(setPlans)
    paymentsReady().then(setReady)
  }, [])

  // back from Paystack: ?reference=… (and ?trxref=…), or ?cancelled=1
  const reference = params.get('reference') || params.get('trxref')
  useEffect(() => {
    if (params.get('cancelled')) {
      toast('Checkout cancelled — no money was taken.')
      setParams({}, { replace: true })
      return
    }
    if (!reference) return
    check(reference)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference])

  const check = async (ref: string) => {
    setRet({ kind: 'checking' })
    const r = await verifyPayment(ref)
    if (r.status === 'success') {
      await refreshProfile()
      setRet({ kind: 'success', until: r.plusUntil ?? null })
      navigator.vibrate?.([30, 40, 30])
    } else if (r.status === 'error') {
      setRet({ kind: 'error', message: ('message' in r && r.message) || 'Something went wrong.', reference: ref })
    } else {
      setRet({ kind: 'pending', reference: ref })
    }
  }

  const buy = async (plan: Plan) => {
    setBusy(plan.id)
    const err = await startCheckout(plan.id)
    if (err) {
      toast(err, 'error')
      setBusy(null)
    }
  }

  const weekly = plans.find((p) => p.id === 'weekly')
  const savings = useMemo(() => {
    const m = plans.find((p) => p.id === 'monthly')
    if (!weekly || !m) return 0
    const weeklyCost = (weekly.amount_kobo / weekly.days) * m.days
    return Math.round((1 - m.amount_kobo / weeklyCost) * 100)
  }, [plans, weekly])

  const until = profile?.plus_until ? new Date(profile.plus_until).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 pt-4 lg:pt-8">
      {/* hero */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[2rem] border border-gold/30 p-7 sm:p-10">
        <motion.div
          className="absolute inset-0 -z-10 opacity-60"
          style={{ background: 'radial-gradient(120% 120% at 0% 0%, rgba(255,181,71,.35), transparent 50%), radial-gradient(120% 120% at 100% 100%, rgba(255,107,91,.3), transparent 55%), #181526' }}
          animate={{ opacity: [0.5, 0.75, 0.5] }}
          transition={{ duration: 6, repeat: Infinity }}
        />
        <motion.div initial={{ rotate: -12, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="grid h-14 w-14 place-items-center rounded-2xl bg-ember-grad text-ink shadow-glow">
          <Crown size={28} />
        </motion.div>
        <h1 className="h-display mt-5 text-5xl sm:text-6xl">
          dorcmeet <span className="italic text-grad">Plus</span>
        </h1>
        <p className="mt-3 max-w-md text-mist">Move a little faster, a little more quietly. Pay weekly from your allowance — no auto-renew, no surprises.</p>
        {active && (
          <p className="chip mt-5 border-gold/40 bg-gold/15 text-gold"><Check size={14} /> Plus is active until {until}</p>
        )}
      </motion.div>

      {/* back from checkout */}
      <AnimatePresence>
        {ret && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className={`mt-4 rounded-3xl border p-5 ${ret.kind === 'success' ? 'border-mint/30 bg-mint/10' : ret.kind === 'error' ? 'border-ember/30 bg-ember/10' : 'border-line bg-white/[0.04]'}`}>
              {ret.kind === 'checking' && <p className="flex items-center gap-2"><Loader2 className="animate-spin" size={18} /> Confirming your payment with Paystack…</p>}
              {ret.kind === 'success' && (
                <div>
                  <p className="h-display text-3xl text-mint">You’re Plus ✨</p>
                  <p className="mt-1 text-sm text-white/80">Everything’s unlocked{ret.until ? ` until ${new Date(ret.until).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}.</p>
                  <Link to="/app/likes" className="btn-primary mt-4">See who wants to connect</Link>
                </div>
              )}
              {ret.kind === 'pending' && (
                <div>
                  <p className="font-semibold">Payment not confirmed yet</p>
                  <p className="mt-1 text-sm text-mist">Bank transfers can take a few minutes. Plus unlocks automatically as soon as Paystack confirms — you don’t need to pay again.</p>
                  <button className="btn-ghost mt-3" onClick={() => check(ret.reference)}>Check again</button>
                </div>
              )}
              {ret.kind === 'error' && (
                <div>
                  <p className="font-semibold text-ember">{ret.message}</p>
                  <button className="btn-ghost mt-3" onClick={() => check(ret.reference)}>Try again</button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* perks */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {PERKS.map((p, i) => (
          <motion.div key={p.title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04 }} className="card flex gap-4 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold"><p.icon size={20} /></span>
            <div>
              <p className="font-semibold">{p.title}</p>
              <p className="mt-0.5 text-sm text-mist">{p.body}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* plans */}
      <h2 className="h-display mt-10 text-3xl">{active ? 'Add more time' : 'Choose your plan'}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {plans.map((plan, i) => {
          const best = plan.id === 'monthly'
          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.06 }}
              className={`relative rounded-3xl border p-6 ${best ? 'border-gold/50 bg-gold/[0.07]' : 'border-line bg-surface'}`}
            >
              {best && savings > 0 && <span className="absolute -top-3 right-5 rounded-full bg-ember-grad px-3 py-1 text-xs font-bold text-ink">Save {savings}%</span>}
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-mist">{plan.name}</p>
              <p className="mt-2 flex items-baseline gap-1.5">
                <span className="h-display text-5xl">{naira(plan.amount_kobo)}</span>
                <span className="text-mist">/ {plan.days === 7 ? 'week' : `${plan.days} days`}</span>
              </p>
              <p className="mt-1 text-sm text-mist">One payment · no auto-renew</p>
              <motion.button
                whileTap={{ scale: 0.97 }}
                className={`${best ? 'btn-primary' : 'btn-ghost'} mt-5 w-full py-3.5`}
                disabled={!ready || !!busy}
                onClick={() => buy(plan)}
              >
                {busy === plan.id ? <><Loader2 className="animate-spin" size={18} /> Opening Paystack…</> : ready === false ? 'Coming soon' : active ? `Add ${plan.days} days` : `Get ${plan.name}`}
              </motion.button>
            </motion.div>
          )
        })}
      </div>
      <p className="mt-5 text-center text-xs text-mist">
        Secure checkout by Paystack — card, bank transfer or USSD. Shows as “dorcmeet” on your statement. Time adds on to any Plus you already have.
      </p>
    </div>
  )
}

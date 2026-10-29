import { AnimatePresence, motion } from 'framer-motion'
import { ArrowCounterClockwise, ArrowsClockwise, Check, Circle, CircleNotch, CreditCard, CrownSimple, EyeSlash, Funnel, Heart, Lightning, RadioButton, Sparkle, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { FREE_CRUSHES, FREE_DAILY_SWIPES, PLUS_CRUSHES, cancelAutoRenew, isPlus, loadPlans, loadSubscription, naira, openCardUpdate, paymentsReady, resumeAutoRenew, startCheckout, verifyPayment, type Plan, type Subscription } from '../lib/plus'
import { Switch } from '../components/Switch'

const PERKS = [
  { icon: Heart, title: 'See who wants to connect', body: 'Skip the guessing — see everyone who already said yes to you.' },
  { icon: Sparkle, title: `${PLUS_CRUSHES} secret crushes`, body: `Up from ${FREE_CRUSHES}. Plus hints like “a 300L in your faculty has a crush on you”.` },
  { icon: Lightning, title: 'Unlimited Discover', body: `No daily cap. Free accounts see ${FREE_DAILY_SWIPES} people a day.` },
  { icon: ArrowCounterClockwise, title: 'Undo “Not now”', body: 'Swiped too fast? Bring them back.' },
  { icon: Funnel, title: 'Filters', body: 'Level, school, hall and interests.' },
  { icon: EyeSlash, title: 'Stealth mode', body: 'Only people you’ve connected with can find you in Discover.' },
]

type ReturnState = { kind: 'checking' } | { kind: 'success'; until: string | null } | { kind: 'pending'; reference: string } | { kind: 'error'; message: string; reference: string }

export default function Plus() {
  const { profile, refreshProfile } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [plans, setPlans] = useState<Plan[]>([])
  const [ready, setReady] = useState<boolean | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const [ret, setRet] = useState<ReturnState | null>(null)
  const [renew, setRenew] = useState(false)
  const [sub, setSub] = useState<Subscription | null>(null)
  const [subBusy, setSubBusy] = useState(false)
  const active = isPlus(profile)

  useEffect(() => {
    loadPlans().then(setPlans)
    paymentsReady().then(setReady)
    loadSubscription().then(setSub)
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
      loadSubscription().then(setSub)
      navigator.vibrate?.([30, 40, 30])
    } else if (r.status === 'error') {
      setRet({ kind: 'error', message: ('message' in r && r.message) || 'Something went wrong.', reference: ref })
    } else if (['failed', 'abandoned', 'reversed'].includes(r.status)) {
      setRet({ kind: 'error', message: r.status === 'abandoned' ? 'That checkout wasn’t completed — no money was taken.' : 'That payment didn’t go through. You haven’t been charged for Plus.', reference: ref })
    } else {
      setRet({ kind: 'pending', reference: ref })
    }
  }

  // back from Paystack via the browser's back button: the page is restored as it was, still "Opening Paystack…"
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(null)
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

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

  // one-time passes are the cards; the auto-renewing plan rides on Monthly as a switch
  const passes = plans.filter((p) => !p.recurring)
  const autoPlan = plans.find((p) => p.recurring)
  const chosen = passes.find((p) => p.id === pick) ?? passes.find((p) => p.id === 'monthly') ?? passes[0]
  const subLive = !!sub && ['active', 'attention', 'non-renewing'].includes(sub.status)
  const canRenew = !!autoPlan && chosen?.id === 'monthly' && !subLive
  const toBuy = canRenew && renew ? autoPlan : chosen
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null)

  const changeSub = async (fn: () => Promise<string | null>, done: string) => {
    setSubBusy(true)
    const err = await fn()
    setSubBusy(false)
    if (err) return toast(err, 'error')
    toast(done, 'success')
    setSub(await loadSubscription())
  }
  const turnOff = () => {
    if (!confirm(`Turn off auto-renew? You keep Plus until ${until ?? 'the end of this month'}, and won’t be charged again.`)) return
    changeSub(cancelAutoRenew, 'Auto-renew is off. No more charges.')
  }
  const cardUpdate = async () => {
    setSubBusy(true)
    const err = await openCardUpdate()
    setSubBusy(false)
    if (err) toast(err, 'error')
  }

  return (
    <div className="page max-w-[720px] pb-10">
      {/* hero */}
      <div className="relative overflow-hidden rounded-card bg-[radial-gradient(100%_120%_at_100%_0%,#B8442F,#6A2420_60%,#1F1517)] px-[22px] py-[26px] sm:p-9" style={{ animation: 'rise .6s both' }}>
        <svg width="120" height="80" viewBox="0 0 120 80" className="absolute -right-1.5 top-2.5 opacity-60" aria-hidden>
          <circle cx="45" cy="40" r="30" fill="none" stroke="#FFB547" strokeWidth="1.5" style={{ animation: 'ringL 1.2s .2s both' }} />
          <circle cx="75" cy="40" r="30" fill="none" stroke="#FFB547" strokeWidth="1.5" style={{ animation: 'ringR 1.2s .2s both' }} />
        </svg>
        <CrownSimple size={30} weight="fill" className="text-ember-200 [filter:drop-shadow(0_0_14px_#FF6B5B)]" style={{ animation: 'badgePop .7s .15s both' }} />
        <h1 className="mt-3.5 font-display text-[44px] font-normal leading-[1.02] tracking-[-0.01em] sm:text-[56px]">
          dorcmeet <span className="text-grad pr-[.08em]">Plus</span>
        </h1>
        <p className="mt-2 max-w-[420px] text-dusk-300 [text-wrap:pretty]">Move a little faster, a little more quietly. Pay weekly or monthly from your allowance — it only renews if you switch that on.</p>
        {active && (
          <p className="tag-gold mt-4 gap-[5px] px-[11px]"><Check size={13} /> Plus is active until {until}</p>
        )}
      </div>

      {/* auto-renew status, when they have it */}
      {sub && sub.status !== 'completed' && (sub.status !== 'cancelled' || (active && sub.subscription_code)) && (
        <div
          className={`mt-3 rounded-card bg-surface p-4 ${sub.status === 'attention' ? 'shadow-[inset_0_0_0_1px_#A8402F]' : 'shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)]'}`}
          style={{ animation: 'rise .5s .1s both' }}
        >
          <div className="flex items-start gap-3">
            {sub.status === 'attention' ? <WarningCircle size={22} className="mt-0.5 shrink-0 text-ember" /> : <ArrowsClockwise size={22} className={`mt-0.5 shrink-0 ${sub.status === 'active' ? 'text-gold' : 'text-dusk-500'}`} />}
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {sub.status === 'active' ? 'Auto-renew is on' : sub.status === 'attention' ? 'Your last renewal didn’t go through' : sub.status === 'pending' ? 'Setting up auto-renew…' : 'Auto-renew is off'}
              </p>
              <p className="mt-0.5 text-[13px] text-dusk-500">
                {sub.status === 'active'
                  ? `Next charge ${autoPlan ? naira(autoPlan.amount_kobo) : ''} on ${day(sub.next_payment_at) ?? 'your renewal date'}${sub.card ? ` · ${sub.card}` : ''}`
                  : sub.status === 'attention'
                    ? 'Update your card and Paystack will try again. Your Plus time already paid for still counts.'
                    : sub.status === 'pending'
                      ? 'Paystack is confirming it — this takes a moment.'
                      : `You keep Plus until ${until ?? 'the end of this month'}, with no more charges.`}
              </p>
            </div>
          </div>
          {sub.status !== 'pending' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(sub.status === 'active' || sub.status === 'attention') && (
                <>
                  <button className="btn-ghost h-9 px-3.5 text-[13px]" disabled={subBusy} onClick={cardUpdate}><CreditCard size={16} /> Update card</button>
                  <button className="btn-text h-9 px-2 text-[13px] text-dusk-400 hover:text-ember-300" disabled={subBusy} onClick={turnOff}>Turn off auto-renew</button>
                </>
              )}
              {(sub.status === 'non-renewing' || sub.status === 'cancelled') && (
                <button className="btn-ghost h-9 px-3.5 text-[13px]" disabled={subBusy} onClick={() => changeSub(resumeAutoRenew, 'Auto-renew is back on.')}>
                  <ArrowsClockwise size={16} /> Turn auto-renew back on
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* back from checkout */}
      <AnimatePresence>
        {ret && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div
              className={`mt-3 rounded-card bg-surface p-[18px] ${ret.kind === 'success' ? 'shadow-[inset_0_0_0_1px_#FF6B5B,0_0_40px_-12px_#FF6B5B]' : ret.kind === 'error' ? 'shadow-[inset_0_0_0_1px_#A8402F]' : 'shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}
              style={ret.kind === 'success' ? { animation: 'pop .6s both' } : undefined}
            >
              {ret.kind === 'checking' && <p className="flex items-center gap-2 text-dusk-300"><CircleNotch className="animate-spin text-gold" size={18} /> Confirming your payment with Paystack…</p>}
              {ret.kind === 'success' && (
                <div>
                  <p className="flex items-center gap-2 font-display text-[28px] leading-[1.02] text-ember-200"><Sparkle weight="fill" size={22} /> You’re Plus</p>
                  <p className="mt-1 text-sm text-dusk-300">Everything’s unlocked{ret.until ? ` until ${new Date(ret.until).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}.</p>
                  <Link to="/app/likes" className="btn-primary mt-3">See who wants to connect</Link>
                </div>
              )}
              {ret.kind === 'pending' && (
                <div>
                  <p className="font-medium">Payment not confirmed yet</p>
                  <p className="mt-1 text-sm text-dusk-400">Bank transfers can take a few minutes. Plus unlocks automatically as soon as Paystack confirms — you don’t need to pay again.</p>
                  <button className="btn-ghost mt-3" onClick={() => check(ret.reference)}>Check again</button>
                </div>
              )}
              {ret.kind === 'error' && (
                <div>
                  <p className="font-medium text-ember-300">{ret.message}</p>
                  <button className="btn-ghost mt-3" onClick={() => check(ret.reference)}>Try again</button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* perks */}
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-x-[18px] gap-y-1">
        {PERKS.map((p, i) => (
          <div key={p.title} className="flex gap-3 py-2.5" style={{ animation: `rise .5s ${0.1 + i * 0.05}s both` }}>
            <p.icon size={20} className="mt-0.5 shrink-0 text-ember" />
            <div>
              <p className="font-medium">{p.title}</p>
              <p className="mt-0.5 text-[13px] text-dusk-500">{p.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* plans: pick one, then one button opens Paystack */}
      <h2 className="mb-2.5 mt-[22px] font-display text-[28px] font-normal leading-[1.02] tracking-[-0.01em]">{active ? 'Add more time' : 'Choose your plan'}</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {passes.map((plan, i) => {
          const on = chosen?.id === plan.id
          return (
            <motion.button
              key={plan.id}
              whileTap={{ scale: 0.98 }}
              onClick={() => setPick(plan.id)}
              role="radio"
              aria-checked={on}
              className={`relative rounded-card bg-surface p-4 text-left transition-shadow duration-[400ms] ${on ? 'shadow-[inset_0_0_0_1px_#FF6B5B,0_0_40px_-12px_#FF6B5B]' : 'shadow-[inset_0_0_0_1px_#433632]'}`}
              style={{ animation: `rise .5s ${0.3 + i * 0.07}s both` }}
            >
              <span className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.12em] text-dusk-400">{plan.name}</span>
                {on ? <RadioButton size={18} weight="fill" className="text-ember" /> : <Circle size={18} className="text-dusk-600" />}
              </span>
              <span className="mt-2 block text-[30px] font-medium tracking-[-0.01em]">{naira(plan.amount_kobo)}</span>
              <span className="text-[13px] text-dusk-500">/ {plan.days === 7 ? 'week' : `${plan.days} days`}</span>
              {plan.id === 'monthly' && savings > 0 && <span className="tag-gold absolute bottom-3.5 right-3 px-[11px]">Save {savings}%</span>}
            </motion.button>
          )
        })}
      </div>
      <AnimatePresence initial={false}>
        {canRenew && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: [0.2, 0.9, 0.2, 1] }} className="overflow-hidden">
            <div className={`mt-2.5 rounded-card bg-surface px-4 transition-shadow duration-300 ${renew ? 'shadow-[inset_0_0_0_1px_#9C6A1E]' : ''}`}>
              <div className="flex items-center gap-3.5 py-3.5">
                <ArrowsClockwise size={20} className={`shrink-0 ${renew ? 'text-gold' : 'text-dusk-500'}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">Renew automatically</p>
                  <p className="mt-0.5 text-[13px] text-dusk-500">{naira(autoPlan!.amount_kobo)} from your card every month until you turn it off. Card only.</p>
                </div>
                <Switch checked={renew} onChange={setRenew} label="Renew Monthly automatically" />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        className="btn-primary relative mt-3.5 h-12 w-full overflow-hidden text-[15px] shadow-[0_0_30px_-10px_#FF6B5B]"
        disabled={!ready || !!busy || !toBuy}
        onClick={() => toBuy && buy(toBuy)}
      >
        {busy ? (
          <>
            <span className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,107,91,.3),transparent)]" style={{ animation: 'shimmer 1s infinite' }} />
            Opening Paystack…
          </>
        ) : ready === false ? 'Coming soon' : toBuy ? (toBuy.recurring ? 'Start monthly auto-renew' : active ? `Add ${toBuy.days} days` : `Get ${toBuy.name}`) : 'Loading plans…'}
      </button>
      <p className="mt-3 text-center text-xs text-dusk-600">
        {toBuy?.recurring
          ? 'Charged today, then every month on the same day. Turn it off anytime here — you keep what you’ve paid for.'
          : 'One payment · doesn’t renew.'}{' '}
        Secure checkout by Paystack — card, bank transfer or USSD{toBuy?.recurring ? ' (auto-renew: card only)' : ''}. Shows as “dorcmeet” on your statement. Time adds on to any Plus you already have.
      </p>
    </div>
  )
}

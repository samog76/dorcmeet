import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, DeviceMobile, EnvelopeSimple, LinkSimple, SealCheck } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isBabcockEmail } from '../lib/util'
import { signInWithPastedLink } from '../lib/authLink'
import { sendEmailCode, verifyEmailCode } from '../lib/emailCode'
import { SIGNED_OUT_ELSEWHERE } from '../lib/session'
import { Aurora } from '../components/Aurora'
import { LogoMark, Wordmark } from '../components/Logo'

const CODE_LENGTH = 6
const RESEND_AFTER = 60

function friendly(message: string) {
  if (/rate limit|too many|security purposes/i.test(message)) return 'Too many codes requested. Wait a minute and try again.'
  if (/expired|invalid/i.test(message)) return 'That code is wrong or has expired. Check the latest email or resend.'
  if (/database error|babcock/i.test(message)) return 'Only Babcock student emails (@student.babcock.edu.ng) can join dorcmeet.'
  return message
}

export default function Auth() {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  // this device was signed out because the account signed in somewhere else
  const [elsewhere] = useState(() => {
    try {
      const v = sessionStorage.getItem(SIGNED_OUT_ELSEWHERE) === '1'
      sessionStorage.removeItem(SIGNED_OUT_ELSEWHERE)
      return v
    } catch {
      return false
    }
  })
  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [shake, setShake] = useState(0)
  // 'own' = our edge function emails the code; 'supabase' = fallback while no mail sender is connected
  const [via, setVia] = useState<'own' | 'supabase'>('own')
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const clean = email.trim().toLowerCase()
  const valid = isBabcockEmail(clean)
  const typedDomain = clean.includes('@') && clean.split('@')[1].length > 2

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const sendCode = async () => {
    if (!valid) {
      setError('Use your Babcock student email (@student.babcock.edu.ng).')
      return
    }
    setError(null)
    setBusy(true)
    const sent = await sendEmailCode(clean)
    if (sent.ok) {
      setVia('own')
    } else if (sent.fallback) {
      const { error } = await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/app` } })
      if (error) {
        setBusy(false)
        setError(friendly(error.message))
        return
      }
      setVia('supabase')
    } else {
      setBusy(false)
      setError(sent.message)
      return
    }
    setBusy(false)
    setStep('code')
    setCode(Array(CODE_LENGTH).fill(''))
    setCooldown(sent.ok && sent.retryIn ? sent.retryIn : RESEND_AFTER)
    setTimeout(() => boxes.current[0]?.focus(), 350)
  }

  const verify = async (digits: string) => {
    setBusy(true)
    setError(null)
    const failure =
      via === 'own'
        ? await verifyEmailCode(clean, digits)
        : await supabase.auth.verifyOtp({ email: clean, token: digits, type: 'email' }).then(({ error }) => (error ? friendly(error.message) : null))
    setBusy(false)
    if (failure) {
      setError(failure)
      setShake((s) => s + 1)
      setCode(Array(CODE_LENGTH).fill(''))
      // after the boxes re-enable, or the phone keyboard closes
      setTimeout(() => boxes.current[0]?.focus(), 0)
    }
    // on success the auth listener picks up the session and routes into the app
  }

  const setDigits = (start: number, value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH - start).split('')
    if (!digits.length) return
    const next = [...code]
    digits.forEach((d, i) => (next[start + i] = d))
    setCode(next)
    const focus = Math.min(start + digits.length, CODE_LENGTH - 1)
    boxes.current[focus]?.focus()
    if (next.every(Boolean)) verify(next.join(''))
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-ink">
      <Aurora />
      <div className="relative z-10 mx-auto flex w-full max-w-[460px] flex-1 flex-col px-[22px] pb-[30px] pt-[calc(var(--safe-top)+16px)]">
        {step === 'email' ? (
          <Link to="/" className="btn-text self-start text-dusk-400 hover:text-cream">
            <ArrowLeft size={16} /> Back
          </Link>
        ) : (
          <button onClick={() => { setStep('email'); setError(null) }} className="btn-text self-start text-dusk-400 hover:text-cream">
            <ArrowLeft size={16} /> Change email
          </button>
        )}

        <div className="flex flex-1 flex-col">
          {step === 'email' && (
            <div className="mt-9 flex animate-rise items-center gap-2.5">
              <LogoMark size={36} animate={false} />
              <Wordmark className="text-[31px]" />
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 'email' ? (
              <motion.div key="email" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
                {elsewhere && (
                  <div className="mt-6 flex items-start gap-3 rounded-[14px] bg-[color-mix(in_srgb,#FFB547_9%,#2C1F21)] p-3.5 shadow-[inset_0_0_0_1px_rgba(255,181,71,.35)]" role="status">
                    <DeviceMobile size={20} className="mt-0.5 shrink-0 text-gold" />
                    <p className="text-[13px] leading-snug text-dusk-200">
                      <span className="font-semibold text-cream">You were signed out on this device</span> because your account signed in somewhere else. dorcmeet stays signed in on one device at a time. Sign in again to use it here.
                    </p>
                  </div>
                )}
                <h1 className="h-display mt-[34px] text-[42px] leading-[1.02]" style={{ animation: 'rise .6s .08s both' }}>
                  Babcockians <span className="text-grad">only.</span>
                </h1>
                <p className="mt-2.5 text-dusk-400" style={{ animation: 'rise .6s .14s both' }}>Enter your school email and we’ll send you a 6-digit code. No passwords to remember.</p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    sendCode()
                  }}
                  className="mt-7 space-y-4"
                  style={{ animation: 'rise .6s .2s both' }}
                >
                  <div>
                    <label className="label" htmlFor="email">Babcock email</label>
                    <div className="relative">
                      <input
                        id="email"
                        type="email"
                        inputMode="email"
                        className={`input h-[46px] pr-10 ${typedDomain && !valid ? 'border-ember/50' : ''}`}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value)
                          setError(null)
                        }}
                        placeholder="you@student.babcock.edu.ng"
                        required
                        autoComplete="email"
                        autoFocus
                      />
                      <AnimatePresence>
                        {valid && (
                          <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: [0, 1.3, 1], rotate: [-90, 10, 0] }} exit={{ scale: 0 }} transition={{ duration: 0.5 }} className="absolute right-3 top-1/2 -mt-2.5 text-ember">
                            <SealCheck size={20} weight="fill" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <AnimatePresence>
                      {typedDomain && !valid && (
                        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-[13px] text-ember-300">
                          Use your student email — it ends in @student.babcock.edu.ng.
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                  <ErrorNote error={error} />
                  <button className="btn-primary h-12 w-full text-[15px]" disabled={busy || !valid}>
                    {busy ? 'Sending code…' : 'Send my code'}
                  </button>
                </form>
                <p className="mt-[18px] text-center text-[13px] text-dusk-500">New or returning — it’s the same. We’ll create your account on first sign-in.</p>
              </motion.div>
            ) : (
              <motion.div key="code" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.25 }}>
                <span className="mt-10 grid h-14 w-14 place-items-center rounded-card bg-ember/10 text-ember shadow-[inset_0_0_0_1px_#A8402F]" style={{ animation: 'wiggle 1.6s 1s infinite' }}>
                  <EnvelopeSimple size={26} />
                </span>
                <h1 className="h-display mt-[22px] animate-rise text-[42px] leading-[1.02]">
                  Check your <span className="text-grad">inbox.</span>
                </h1>
                <p className="mt-2.5 text-dusk-400" style={{ animation: 'rise .6s .06s both' }}>
                  We sent a {CODE_LENGTH}-digit code to <span className="break-all text-cream">{clean}</span>. It may take a minute — check spam too.
                </p>

                <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.45 }} className="mt-7 flex justify-between gap-2">
                  {code.map((d, i) => (
                    <motion.input
                      key={i}
                      ref={(el) => (boxes.current[i] = el)}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0, scale: d ? [1, 1.08, 1] : 1 }}
                      transition={{ delay: i * 0.05 }}
                      value={d}
                      inputMode="numeric"
                      autoComplete={i === 0 ? 'one-time-code' : 'off'}
                      aria-label={`Digit ${i + 1}`}
                      disabled={busy}
                      maxLength={CODE_LENGTH}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '')
                        if (!v) {
                          const next = [...code]
                          next[i] = ''
                          setCode(next)
                          return
                        }
                        // a full code arrives via SMS/email autofill or paste; otherwise keep the newest digit
                        setDigits(i, v.length >= CODE_LENGTH ? v : v.slice(-1))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !code[i] && i > 0) {
                          const next = [...code]
                          next[i - 1] = ''
                          setCode(next)
                          boxes.current[i - 1]?.focus()
                        }
                        if (e.key === 'ArrowLeft' && i > 0) boxes.current[i - 1]?.focus()
                        if (e.key === 'ArrowRight' && i < CODE_LENGTH - 1) boxes.current[i + 1]?.focus()
                      }}
                      onPaste={(e) => {
                        e.preventDefault()
                        setDigits(0, e.clipboardData.getData('text'))
                      }}
                      onFocus={(e) => e.target.select()}
                      className={`h-[58px] w-full min-w-0 rounded-[14px] bg-surface text-center text-[26px] font-medium tabular-nums caret-gold outline-none transition-shadow duration-[250ms] focus:shadow-[inset_0_0_0_1.5px_#FFB547] ${d ? 'shadow-[inset_0_0_0_1px_rgba(255,181,71,.55)]' : 'shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}
                    />
                  ))}
                </motion.div>

                {busy && (
                  <>
                    <div className="relative mt-3.5 h-0.5 overflow-hidden rounded-sm bg-dusk-800">
                      <span className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent,#FF6B5B,transparent)]" />
                    </div>
                    <p className="mt-2 text-[13px] text-ember-300">Checking…</p>
                  </>
                )}
                <div className="mt-4">
                  <ErrorNote error={error} />
                </div>

                <button className="btn-primary mt-4 h-12 w-full text-[15px]" disabled={busy || code.some((d) => !d)} onClick={() => verify(code.join(''))}>
                  Verify &amp; continue
                </button>
                {via === 'supabase' && <LinkSignIn />}
                <p className="mt-[18px] text-center text-[13px] text-dusk-500">
                  Didn’t get it?{' '}
                  {cooldown > 0 ? (
                    <span className="tabular-nums">Resend in {cooldown}s</span>
                  ) : (
                    <button className="font-semibold text-gold hover:underline" onClick={sendCode} disabled={busy}>
                      Send a new code
                    </button>
                  )}
                </p>
                {cooldown <= 0 && (
                  <div className="mt-4 rounded-[14px] bg-cream/[0.04] p-3.5 text-[13px] leading-snug text-dusk-400 shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)]">
                    <p className="font-semibold text-dusk-200">Still nothing?</p>
                    <p className="mt-1">Check Spam or Junk, and search your inbox for “dorcmeet”. Some Babcock inboxes block emails from outside the school. If yours does, email <a href="mailto:support@dorcmeet.com" className="text-gold underline underline-offset-2">support@dorcmeet.com</a> and we’ll help you get in.</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-auto pt-[30px] text-center text-[11px] text-dusk-600">By continuing you agree to be kind, keep it respectful, and follow the Student Handbook.</p>
        </div>
      </div>
    </div>
  )
}

/** Fallback for emails that contain a sign-in link rather than a code. */
function LinkSignIn() {
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (value = link) => {
    if (!value.trim()) return
    setBusy(true)
    setError(null)
    const err = await signInWithPastedLink(value)
    setBusy(false)
    if (err) setError(err)
    // on success the auth listener routes into the app
  }

  return (
    <div className="mt-6 rounded-card bg-surface p-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[14px] bg-ember/10 text-ember shadow-[inset_0_0_0_1px_#5E2620]"><LinkSimple size={18} /></span>
        <span className="text-sm">
          <span className="block font-semibold">Got a link instead of a code?</span>
          <span className="text-mist">Paste it here to sign in.</span>
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <p className="mt-4 text-xs leading-relaxed text-mist">
              Long-press the link in the email → <span className="text-cream">Copy link</span>, then paste below. If you already tapped it and saw a “can’t connect to localhost” page, copy that page’s address instead.
            </p>
            <textarea
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onPaste={(e) => {
                const v = e.clipboardData.getData('text')
                if (v) {
                  e.preventDefault()
                  setLink(v)
                  submit(v)
                }
              }}
              rows={3}
              placeholder="https://…"
              className="input mt-3 resize-none break-all font-mono text-xs"
              aria-label="Sign-in link"
            />
            <div className="mt-2">
              <ErrorNote error={error} />
            </div>
            <button type="button" className="btn-ghost mt-3 w-full" disabled={busy || !link.trim()} onClick={() => submit()}>
              {busy ? 'Signing in…' : 'Sign in with link'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ErrorNote({ error }: { error: string | null }) {
  return (
    <AnimatePresence>
      {error && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-[14px] bg-ember/10 px-4 py-3 text-[13px] text-ember-300 shadow-[inset_0_0_0_1px_#5E2620]">
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, BadgeCheck, Link2, Mail } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isBabcockEmail } from '../lib/util'
import { signInWithPastedLink } from '../lib/authLink'
import { sendEmailCode, verifyEmailCode } from '../lib/emailCode'
import { Aurora } from '../components/Aurora'
import { LogoMark, Wordmark } from '../components/Logo'

const CODE_LENGTH = 6
const RESEND_AFTER = 60

function friendly(message: string) {
  if (/rate limit|too many|security purposes/i.test(message)) return 'Too many codes requested. Wait a minute and try again.'
  if (/expired|invalid/i.test(message)) return 'That code is wrong or has expired. Check the latest email or resend.'
  if (/database error|babcock/i.test(message)) return 'Only Babcock University email addresses can join dorcmeet.'
  return message
}

export default function Auth() {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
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
      setError('Use your Babcock University email address.')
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
      boxes.current[0]?.focus()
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
    <div className="noise relative flex min-h-dvh flex-col bg-ink">
      <Aurora />
      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-10 pt-[calc(var(--safe-top)+20px)]">
        {step === 'email' ? (
          <Link to="/" className="flex items-center gap-2 text-mist hover:text-white">
            <ArrowLeft size={18} /> Back
          </Link>
        ) : (
          <button onClick={() => { setStep('email'); setError(null) }} className="flex items-center gap-2 self-start text-mist hover:text-white">
            <ArrowLeft size={18} /> Change email
          </button>
        )}

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10 flex flex-1 flex-col">
          <div className="flex items-center gap-2.5">
            <LogoMark size={40} />
            <Wordmark className="text-3xl" />
          </div>

          <AnimatePresence mode="wait">
            {step === 'email' ? (
              <motion.div key="email" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
                <h1 className="h-display mt-10 text-5xl leading-none">
                  Babcockians <span className="italic text-grad">only.</span>
                </h1>
                <p className="mt-3 text-mist">Enter your school email and we’ll send you a 6-digit code. No passwords to remember.</p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    sendCode()
                  }}
                  className="mt-8 space-y-4"
                >
                  <div>
                    <label className="label" htmlFor="email">Babcock email</label>
                    <div className="relative">
                      <input
                        id="email"
                        type="email"
                        inputMode="email"
                        className={`input pr-11 ${typedDomain && !valid ? 'border-ember/50' : ''}`}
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
                          <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} className="absolute right-3 top-1/2 -translate-y-1/2 text-mint">
                            <BadgeCheck size={20} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <AnimatePresence>
                      {typedDomain && !valid && (
                        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-sm text-ember">
                          Only @babcock.edu.ng addresses can join.
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                  <ErrorNote error={error} />
                  <button className="btn-primary w-full py-4 text-base" disabled={busy || !valid}>
                    {busy ? 'Sending code…' : 'Send my code'}
                  </button>
                </form>
                <p className="mt-6 text-center text-sm text-mist">New or returning — it’s the same. We’ll create your account on first sign-in.</p>
              </motion.div>
            ) : (
              <motion.div key="code" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.25 }}>
                <motion.div className="mt-10 grid h-16 w-16 place-items-center rounded-[1.4rem] bg-iris/15 text-iris" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.4 }}>
                  <Mail size={28} />
                </motion.div>
                <h1 className="h-display mt-6 text-5xl leading-none">
                  Check your <span className="italic text-grad">inbox.</span>
                </h1>
                <p className="mt-3 text-mist">
                  We sent a {CODE_LENGTH}-digit code to <span className="break-all text-white">{clean}</span>. It may take a minute — check spam too.
                </p>

                <motion.div key={shake} animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : {}} transition={{ duration: 0.4 }} className="mt-8 flex justify-between gap-2">
                  {code.map((d, i) => (
                    <motion.input
                      key={i}
                      ref={(el) => (boxes.current[i] = el)}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0, scale: d ? [1, 1.08, 1] : 1 }}
                      transition={{ delay: i * 0.04 }}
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
                      className={`h-14 w-full min-w-0 rounded-2xl border bg-white/[0.05] text-center font-display text-3xl outline-none transition focus:border-gold/70 focus:bg-white/[0.08] sm:h-16 ${d ? 'border-gold/40' : 'border-line'}`}
                    />
                  ))}
                </motion.div>

                <div className="mt-4">
                  <ErrorNote error={error} />
                </div>

                <button className="btn-primary mt-4 w-full py-4 text-base" disabled={busy || code.some((d) => !d)} onClick={() => verify(code.join(''))}>
                  {busy ? 'Checking…' : 'Verify & continue'}
                </button>
                {via === 'supabase' && <LinkSignIn />}
                <p className="mt-6 text-center text-sm text-mist">
                  Didn’t get it?{' '}
                  {cooldown > 0 ? (
                    <span className="tabular-nums">Resend in {cooldown}s</span>
                  ) : (
                    <button className="font-semibold text-gold hover:underline" onClick={sendCode} disabled={busy}>
                      Send a new code
                    </button>
                  )}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-auto pt-10 text-center text-xs text-mist/70">By continuing you agree to be kind, keep it respectful, and follow the Student Handbook.</p>
        </motion.div>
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
    <div className="mt-6 rounded-3xl border border-line bg-white/[0.03] p-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-iris/15 text-iris"><Link2 size={18} /></span>
        <span className="text-sm">
          <span className="block font-semibold">Got a link instead of a code?</span>
          <span className="text-mist">Paste it here to sign in.</span>
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <p className="mt-4 text-xs leading-relaxed text-mist">
              Long-press the link in the email → <span className="text-white">Copy link</span>, then paste below. If you already tapped it and saw a “can’t connect to localhost” page, copy that page’s address instead.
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
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

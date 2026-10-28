import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, BadgeCheck, Eye, EyeOff, Mail } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Aurora } from '../components/Aurora'
import { LogoMark, Wordmark } from '../components/Logo'

export default function Auth() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'signin' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const isBabcock = /babcock\.edu\.ng$/i.test(email.trim())

  const google = async () => {
    setError(null)
    setGoogleBusy(true)
    // signInWithOAuth redirects blindly; check the provider is on so users never land on a raw error page
    const enabled = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    })
      .then((r) => r.json())
      .then((s) => s?.external?.google !== false)
      .catch(() => true)
    if (!enabled) {
      setGoogleBusy(false)
      setError('Google sign-in isn’t switched on yet. Use email for now.')
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/app`, queryParams: { prompt: 'select_account' } },
    })
    if (error) {
      setGoogleBusy(false)
      setError(error.message)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { first_name: name.trim() }, emailRedirectTo: `${window.location.origin}/app` },
      })
      if (error) setError(error.message)
      else if (!data.session) setSent(true)
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(error.message === 'Invalid login credentials' ? 'That email and password don’t match.' : error.message)
    }
    setBusy(false)
  }

  return (
    <div className="noise relative flex min-h-dvh flex-col bg-ink">
      <Aurora />
      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-10 pt-[calc(var(--safe-top)+20px)]">
        <Link to="/" className="flex items-center gap-2 text-mist hover:text-white">
          <ArrowLeft size={18} /> Back
        </Link>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10 flex flex-1 flex-col">
          <div className="flex items-center gap-2.5">
            <LogoMark size={40} />
            <Wordmark className="text-3xl" />
          </div>

          <AnimatePresence mode="wait">
            {sent ? (
              <motion.div key="sent" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-12 text-center">
                <motion.div className="mx-auto grid h-20 w-20 place-items-center rounded-[1.75rem] bg-iris/15 text-iris" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1 }}>
                  <Mail size={34} />
                </motion.div>
                <h1 className="h-display mt-6 text-4xl">Check your inbox</h1>
                <p className="mt-3 text-mist">
                  We sent a confirmation link to <span className="text-white">{email}</span>. Open it on this device and you’re in.
                </p>
                <button className="btn-ghost mt-8" onClick={() => { setSent(false); setMode('signin') }}>
                  Back to sign in
                </button>
              </motion.div>
            ) : (
              <motion.div key={mode} initial={{ opacity: 0, x: mode === 'signup' ? 30 : -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: mode === 'signup' ? -30 : 30 }} transition={{ duration: 0.25 }}>
                <h1 className="h-display mt-10 text-5xl leading-none">
                  {mode === 'signup' ? (
                    <>Hello, <span className="italic text-grad">stranger.</span></>
                  ) : (
                    <>Welcome <span className="italic text-grad">back.</span></>
                  )}
                </h1>
                <p className="mt-3 text-mist">
                  {mode === 'signup' ? 'Use your Babcock email to get the verified badge.' : 'Pick up where you left off.'}
                </p>

                <motion.button
                  type="button"
                  onClick={google}
                  disabled={googleBusy}
                  whileTap={{ scale: 0.97 }}
                  className="btn mt-8 w-full bg-white py-4 text-base text-[#1f1f1f] hover:bg-white/90"
                >
                  <GoogleLogo />
                  {googleBusy ? 'Opening Google…' : 'Continue with Google'}
                </motion.button>
                <div className="my-6 flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.18em] text-mist/70">
                  <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={submit} className="space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label className="label" htmlFor="name">First name</label>
                      <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="What should people call you?" required autoComplete="given-name" />
                    </div>
                  )}
                  <div>
                    <label className="label" htmlFor="email">Email</label>
                    <div className="relative">
                      <input id="email" type="email" className="input pr-11" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@student.babcock.edu.ng" required autoComplete="email" />
                      <AnimatePresence>
                        {isBabcock && (
                          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute right-3 top-1/2 -translate-y-1/2 text-iris" title="Babcock email — you’ll be verified">
                            <BadgeCheck size={20} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="password">Password</label>
                    <div className="relative">
                      <input id="password" type={show ? 'text' : 'password'} className="input pr-11" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={mode === 'signup' ? 8 : undefined} required autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
                      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-mist hover:text-white" aria-label={show ? 'Hide password' : 'Show password'}>
                        {show ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                  <AnimatePresence>
                    {error && (
                      <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-ember">
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <button className="btn-primary w-full py-4 text-base" disabled={busy}>
                    {busy ? 'One sec…' : mode === 'signup' ? 'Create account' : 'Sign in'}
                  </button>
                </form>

                <p className="mt-6 text-center text-sm text-mist">
                  {mode === 'signup' ? 'Already on dorcmeet?' : 'New here?'}{' '}
                  <button className="font-semibold text-gold hover:underline" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(null) }}>
                    {mode === 'signup' ? 'Sign in' : 'Create an account'}
                  </button>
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

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

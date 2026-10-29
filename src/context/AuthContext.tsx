import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { disablePush } from '../lib/push'
import { setSharingSpot } from '../lib/presence'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** true once we have looked for the profile of the current session */
  profileChecked: boolean
  /** server-confirmed admin; every admin RPC re-checks this itself */
  isAdmin: boolean
  refreshProfile: () => Promise<void>
  updateProfile: (patch: Partial<Profile>) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileChecked, setProfileChecked] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfile(null)
      setProfileChecked(false)
      setIsAdmin(false)
      return
    }
    const [{ data }, { data: admin }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.rpc('is_admin'),
    ])
    setProfile((data as Profile) ?? null)
    setIsAdmin(admin === true)
    setProfileChecked(true)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      // defer: calling supabase inside this callback can deadlock the auth lock
      setTimeout(() => loadProfile(s?.user.id), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  // heartbeat for "online now"
  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    const beat = () => {
      if (document.visibilityState === 'visible') {
        supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', uid).then(() => {})
      }
    }
    beat()
    const t = setInterval(beat, 60_000)
    document.addEventListener('visibilitychange', beat)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', beat)
    }
  }, [session?.user.id])

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id])

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      const uid = session?.user.id
      if (!uid) return { error: 'Not signed in' }
      // strip server-managed columns
      const { id: _i, verified: _v, created_at: _c, suspended: _s, plus_until: _p, ...rest } = patch
      const { data, error } = await supabase.from('profiles').update(rest).eq('id', uid).select('*').single()
      if (error) return { error: error.message }
      setProfile(data as Profile)
      return { error: null }
    },
    [session?.user.id],
  )

  const signOut = useCallback(async () => {
    // stop this device getting the account's notifications once signed out
    await disablePush().catch(() => {})
    // and stop showing their campus spot
    await setSharingSpot(false).catch(() => {})
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  return (
    <Ctx.Provider value={{ session, profile, loading, profileChecked, isAdmin, refreshProfile, updateProfile, signOut }}>{children}</Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}

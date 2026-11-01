import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { disablePush } from '../lib/push'
import { setSharingSpot } from '../lib/presence'
import { deletePhoto } from '../lib/photos'
import { SIGNED_OUT_ELSEWHERE, endedElsewhere } from '../lib/session'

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

  const retry = useRef<ReturnType<typeof setTimeout>>()
  // true while this device's own "Sign out" runs, so it isn't mistaken for a sign-in elsewhere
  const userSignOut = useRef(false)
  const loadProfile = useCallback(async (uid: string | undefined) => {
    clearTimeout(retry.current)
    if (!uid) {
      setProfile(null)
      setProfileChecked(false)
      setIsAdmin(false)
      return
    }
    const [{ data, error }, { data: admin, error: adminError }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.rpc('is_admin'),
    ])
    // a network blip (switching apps on a flaky connection) must not wipe the profile: that would swap
    // the whole app for "Almost there" and drop a call in progress. Keep what we had and try again later.
    if (error) {
      retry.current = setTimeout(() => loadProfile(uid), 5000)
      return
    }
    clearTimeout(retry.current)
    setProfile((data as Profile) ?? null)
    if (!adminError) setIsAdmin(admin === true)
    setProfileChecked(true)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      setLoading(false)
    })
    let lastUid: string | undefined
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // signed out without tapping "Sign out" here: the account signed in on another device
      if (event === 'SIGNED_OUT' && lastUid && !userSignOut.current) {
        try {
          sessionStorage.setItem(SIGNED_OUT_ELSEWHERE, '1')
        } catch {
          /* storage unavailable */
        }
      }
      if (event === 'SIGNED_OUT') userSignOut.current = false
      setSession(s)
      // token refreshes and the "signed in again" that fires when the tab comes back don't change who
      // you are, so don't reload the profile for them
      const same = s?.user.id === lastUid && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN')
      lastUid = s?.user.id
      if (same) return
      // defer: calling supabase inside this callback can deadlock the auth lock
      setTimeout(() => loadProfile(s?.user.id), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  // one device at a time: notice soon after another device signs in on this account
  useEffect(() => {
    if (!session?.user.id) return
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const { error } = await supabase.auth.getUser()
      if (!endedElsewhere(error)) return
      try {
        sessionStorage.setItem(SIGNED_OUT_ELSEWHERE, '1')
      } catch {
        /* storage unavailable */
      }
      await disablePush().catch(() => {})
      await supabase.auth.signOut({ scope: 'local' })
      setProfile(null)
    }
    check()
    const t = setInterval(check, 2 * 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [session?.user.id])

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
      const before = profile?.photos ?? []
      const { data, error } = await supabase.from('profiles').update(rest).eq('id', uid).select('*').single()
      if (error) return { error: error.message }
      // photos dropped from the saved profile are removed from storage now, not when the X was tapped
      if (patch.photos) before.filter((p) => !patch.photos!.includes(p)).forEach((p) => deletePhoto(p))
      setProfile(data as Profile)
      return { error: null }
    },
    [session?.user.id, profile?.photos],
  )

  const signOut = useCallback(async () => {
    userSignOut.current = true
    // stop this device getting the account's notifications once signed out
    await disablePush().catch(() => {})
    // and stop showing their campus spot
    await setSharingSpot(false).catch(() => {})
    // this device only (the default would sign the account out everywhere)
    await supabase.auth.signOut({ scope: 'local' })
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

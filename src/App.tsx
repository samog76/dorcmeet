import { lazy, Suspense } from 'react'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Prohibit, Wrench } from '@phosphor-icons/react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { DiscreetProvider, useDiscreet } from './context/DiscreetContext'
import { InboxProvider } from './context/InboxContext'
import { CallProvider } from './context/CallContext'
import { AppShell } from './components/AppShell'
import { CallOverlay } from './components/CallOverlay'
import { Decoy } from './components/Decoy'
import { FullScreenSpinner } from './components/Spinner'
import { InstallGate } from './components/InstallGate'
import { mustInstall } from './lib/install'
import Landing from './pages/Landing'
import Auth from './pages/Auth'

const Onboarding = lazy(() => import('./pages/Onboarding'))
const Discover = lazy(() => import('./pages/Discover'))
const Chats = lazy(() => import('./pages/Chats'))
const Chat = lazy(() => import('./pages/Chat'))
const Find = lazy(() => import('./pages/Find'))
const Hangouts = lazy(() => import('./pages/Hangouts'))
const Guide = lazy(() => import('./pages/Guide'))
const CampusMap = lazy(() => import('./pages/CampusMap'))
const Me = lazy(() => import('./pages/Me'))
const Plus = lazy(() => import('./pages/Plus'))
const Likes = lazy(() => import('./pages/Likes'))
const AdminPayments = lazy(() => import('./pages/admin/Payments'))
const AdminShell = lazy(() => import('./pages/admin/AdminShell').then((m) => ({ default: m.AdminShell })))
const AdminOverview = lazy(() => import('./pages/admin/Overview'))
const AdminReports = lazy(() => import('./pages/admin/Reports'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminHangouts = lazy(() => import('./pages/admin/Hangouts'))
const AdminAnnouncements = lazy(() => import('./pages/admin/Announcements'))
const AdminLog = lazy(() => import('./pages/admin/Log'))

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenSpinner />
  // back to where they were headed before signing in (e.g. a chat from a notification)
  const from = (location.state as { from?: string } | null)?.from
  if (session) return <Navigate to={from?.startsWith('/app') || from?.startsWith('/admin') ? from : '/app'} replace />
  return <>{children}</>
}

/** Phones get the Home Screen app only; computers and tablets carry on in the browser. */
function PhoneGate({ children }: { children: React.ReactNode }) {
  return mustInstall() ? <InstallGate /> : <>{children}</>
}

function RequireAuth() {
  const { session, profile, loading, profileChecked, refreshProfile, signOut } = useAuth()
  const location = useLocation()
  if (session && profileChecked && !profile) return <ProfileMissing onRetry={refreshProfile} onSignOut={signOut} />
  if (profile?.suspended) return <Suspended onSignOut={signOut} />
  if (loading || (session && !profile)) return <FullScreenSpinner />
  if (!session) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />
  return (
    <InboxProvider>
      <CallProvider>
        <Outlet />
        <CallOverlay />
      </CallProvider>
    </InboxProvider>
  )
}

function Suspended({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-ink px-6 text-center">
      <div className="max-w-sm">
        <span className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-[22px] bg-surface text-gold shadow-edge"><Prohibit size={32} /></span>
        <h1 className="h-display mt-4 text-[38px] leading-[1.02]">Account suspended</h1>
        <p className="mt-2 text-dusk-400">Your dorcmeet account has been suspended after a review of reports. If you think this is a mistake, email <a href="mailto:support@dorcmeet.com" className="text-cream underline underline-offset-2">support@dorcmeet.com</a>.</p>
        <button className="btn-ghost mt-6" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  )
}

function ProfileMissing({ onRetry, onSignOut }: { onRetry: () => void; onSignOut: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-ink px-6 text-center">
      <div className="max-w-sm">
        <span className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-[22px] bg-surface text-gold shadow-edge"><Wrench size={32} /></span>
        <h1 className="h-display mt-4 text-[38px] leading-[1.02]">Almost there</h1>
        <p className="mt-2 text-dusk-400">You’re signed in, but your profile isn’t ready yet. Give it a moment and try again.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button className="btn-primary" onClick={onRetry}>Try again</button>
          <button className="btn-ghost" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </div>
  )
}

function RequireOnboarded() {
  const { profile } = useAuth()
  if (profile && !profile.onboarded) return <Navigate to="/onboarding" replace />
  return <AppShell />
}

function DecoyLayer() {
  const { hidden } = useDiscreet()
  return <AnimatePresence>{hidden && <Decoy />}</AnimatePresence>
}

export default function App() {
  return (
    <BrowserRouter>
      {/* honour the OS "reduce motion" setting for every transform animation */}
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <DiscreetProvider>
            <AuthProvider>
              <Suspense fallback={<FullScreenSpinner />}>
                <Routes>
                  <Route path="/" element={<PublicOnly><Landing /></PublicOnly>} />
                  <Route path="/auth" element={<PhoneGate><PublicOnly><Auth /></PublicOnly></PhoneGate>} />
                  <Route element={<PhoneGate><RequireAuth /></PhoneGate>}>
                    <Route path="/onboarding" element={<Onboarding />} />
                    <Route path="/admin" element={<AdminShell />}>
                      <Route index element={<AdminOverview />} />
                      <Route path="reports" element={<AdminReports />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="hangouts" element={<AdminHangouts />} />
                      <Route path="announcements" element={<AdminAnnouncements />} />
                      <Route path="log" element={<AdminLog />} />
                      <Route path="payments" element={<AdminPayments />} />
                    </Route>
                    <Route path="/app" element={<RequireOnboarded />}>
                      <Route index element={<Discover />} />
                      <Route path="chats" element={<Chats />} />
                      <Route path="chat/:matchId" element={<Chat />} />
                      <Route path="find/:matchId" element={<Find />} />
                      <Route path="hangouts" element={<Hangouts />} />
                      <Route path="guide" element={<Guide />} />
                      <Route path="map" element={<CampusMap />} />
                      <Route path="me" element={<Me />} />
                      <Route path="plus" element={<Plus />} />
                      <Route path="likes" element={<Likes />} />
                      <Route path="notifications" element={<Navigate to="/app/me" replace state={{ focus: 'notifications' }} />} />
                      <Route path="photos" element={<Navigate to="/app/me" replace state={{ focus: 'photos' }} />} />
                    </Route>
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              <DecoyLayer />
            </AuthProvider>
          </DiscreetProvider>
        </ToastProvider>
      </MotionConfig>
    </BrowserRouter>
  )
}

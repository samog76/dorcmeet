import { lazy, Suspense } from 'react'
import { AnimatePresence } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { DiscreetProvider, useDiscreet } from './context/DiscreetContext'
import { InboxProvider } from './context/InboxContext'
import { CallProvider } from './context/CallContext'
import { AppShell } from './components/AppShell'
import { CallOverlay } from './components/CallOverlay'
import { Decoy } from './components/Decoy'
import { FullScreenSpinner } from './components/Spinner'
import Landing from './pages/Landing'
import Auth from './pages/Auth'

const Onboarding = lazy(() => import('./pages/Onboarding'))
const Discover = lazy(() => import('./pages/Discover'))
const Chats = lazy(() => import('./pages/Chats'))
const Chat = lazy(() => import('./pages/Chat'))
const Find = lazy(() => import('./pages/Find'))
const Hangouts = lazy(() => import('./pages/Hangouts'))
const Guide = lazy(() => import('./pages/Guide'))
const Me = lazy(() => import('./pages/Me'))

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (session) return <Navigate to="/app" replace />
  return <>{children}</>
}

function RequireAuth() {
  const { session, profile, loading } = useAuth()
  if (loading || (session && !profile)) return <FullScreenSpinner />
  if (!session) return <Navigate to="/auth" replace />
  return (
    <InboxProvider>
      <CallProvider>
        <Outlet />
        <CallOverlay />
      </CallProvider>
    </InboxProvider>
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
      <ToastProvider>
        <DiscreetProvider>
          <AuthProvider>
            <Suspense fallback={<FullScreenSpinner />}>
              <Routes>
                <Route path="/" element={<PublicOnly><Landing /></PublicOnly>} />
                <Route path="/auth" element={<PublicOnly><Auth /></PublicOnly>} />
                <Route element={<RequireAuth />}>
                  <Route path="/onboarding" element={<Onboarding />} />
                  <Route path="/app" element={<RequireOnboarded />}>
                    <Route index element={<Discover />} />
                    <Route path="chats" element={<Chats />} />
                    <Route path="chat/:matchId" element={<Chat />} />
                    <Route path="find/:matchId" element={<Find />} />
                    <Route path="hangouts" element={<Hangouts />} />
                    <Route path="guide" element={<Guide />} />
                    <Route path="me" element={<Me />} />
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            <DecoyLayer />
          </AuthProvider>
        </DiscreetProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'

import { Frame } from './components/Frame'
import { ShortcutsOverlay, SignalOverlay } from './components/Overlays'
import { Spinner } from './components/Spinner'
import { Toast } from './components/Toast'
import { isTypingTarget, overlayOpen } from './lib/motion'
import { SessionProvider, useSession } from './lib/session'
import { TerminalProvider, useTerminal } from './lib/terminal'
import { Dashboard } from './pages/Dashboard'
import { Log } from './pages/Log'
import { Login } from './pages/Login'
import { NotFound } from './pages/NotFound'
import { Portal } from './pages/Portal'
import { Vpn } from './pages/Vpn'

/** Display keys that work on every screen. */
function GlobalKeys() {
  const { cyclePhosphor, fx, setFx, openOverlay } = useTerminal()
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (overlayOpen() || isTypingTarget(event)) return
      const key = event.key.toLowerCase()
      if (key === 'c') cyclePhosphor()
      else if (key === 'f') setFx(!fx)
      else if (key === 'g') navigate('/portal')
      else if (key === 'l') navigate('/log')
      else if (key === 'v') navigate('/vpn')
      else if (key === 'k') openOverlay('signal')
      else if (event.key === '?') openOverlay('shortcuts')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cyclePhosphor, fx, setFx, openOverlay, navigate])
  return null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

/** Waits for the session check, then sends signed-out visitors to /login. */
function Guard({ children }: { children: ReactNode }) {
  const { state } = useSession()
  if (state === 'loading') {
    return (
      <Frame nav={false}>
        <p className="m-0 flex items-center gap-3 text-lead">
          <Spinner label="Connecting" /> LINKING TO THE FLEET...
        </p>
      </Frame>
    )
  }
  if (state === 'out') return <Navigate to="/login" replace />
  return <>{children}</>
}

export function App() {
  return (
    <TerminalProvider>
      <SessionProvider>
        <BrowserRouter>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-[var(--ph)] focus:px-3 focus:py-2 focus:text-[var(--ph-ink)]"
          >
            SKIP TO CONTENT
          </a>
          <GlobalKeys />
          <ScrollTop />
          <Routes>
            <Route path="login" element={<Login />} />
            <Route
              index
              element={
                <Guard>
                  <Dashboard />
                </Guard>
              }
            />
            <Route
              path="portal"
              element={
                <Guard>
                  <Portal />
                </Guard>
              }
            />
            <Route
              path="log"
              element={
                <Guard>
                  <Log />
                </Guard>
              }
            />
            <Route
              path="vpn"
              element={
                <Guard>
                  <Vpn />
                </Guard>
              }
            />
            <Route
              path="*"
              element={
                <Guard>
                  <NotFound />
                </Guard>
              }
            />
          </Routes>
          <ShortcutsOverlay />
          <SignalOverlay />
          <Toast />
        </BrowserRouter>
      </SessionProvider>
    </TerminalProvider>
  )
}

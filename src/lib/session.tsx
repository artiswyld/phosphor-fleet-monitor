import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api } from './api'

type State = 'loading' | 'in' | 'out'

type SessionState = {
  state: State
  defaultPassword: boolean
  login: (password: string) => Promise<void>
  logout: () => Promise<void>
}

const Ctx = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading')
  const [defaultPassword, setDefaultPassword] = useState(false)

  useEffect(() => {
    let alive = true
    api
      .session()
      .then((session) => {
        if (!alive) return
        setDefaultPassword(session.defaultPassword)
        setState(session.authed ? 'in' : 'out')
      })
      .catch(() => {
        if (alive) setState('out')
      })
    return () => {
      alive = false
    }
  }, [])

  const login = useCallback(async (password: string) => {
    await api.login(password)
    setState('in')
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // The cookie is cleared server-side; drop the local state regardless.
    }
    setState('out')
  }, [])

  const value = useMemo(() => ({ state, defaultPassword, login, logout }), [state, defaultPassword, login, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession() {
  const value = useContext(Ctx)
  if (!value) throw new Error('useSession outside SessionProvider')
  return value
}

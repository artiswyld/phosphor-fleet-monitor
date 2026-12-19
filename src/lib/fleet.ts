import { useCallback, useEffect, useRef, useState } from 'react'

import { seedHosts } from '../content'
import { ApiError, api } from './api'
import { load, save } from './storage'
import type { FleetResponse, Host, HostView, SshAccess } from './types'

export const HOSTS_KEY = 'phosphor.hosts'
const POLL_MS = 20_000

/** Placeholder views so the table renders before the first sweep lands. */
export function pendingViews(hosts: Host[]): HostView[] {
  return hosts.map((host) => ({
    ...host,
    status: host.paused ? 'paused' : 'pending',
    lastCheck: null,
    history: [],
    uptime: null,
    latency: null,
    metrics: { checks: 0, ok: 0, streak: 0, ttfb: null, bytes: null, redirects: 0 },
    location: null,
  }))
}

/**
 * The machine list is the operator's: it lives in localStorage and is pushed
 * to the Worker on load and whenever it changes. The Worker owns the checks,
 * the history, the locations and the activity log.
 */
export function useFleet(onUnauthorized: () => void) {
  const [hosts, setHosts] = useState<Host[]>(() => {
    const saved = load<Host[]>(HOSTS_KEY, [])
    return saved.length > 0 ? saved.map((host) => ({ ...host, access: host.access ?? null })) : seedHosts
  })
  const [fleet, setFleet] = useState<FleetResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)

  useEffect(() => save(HOSTS_KEY, hosts), [hosts])

  const run = useCallback(
    async (mode: 'sync' | 'poll' | 'force') => {
      if (running.current) return
      running.current = true
      if (mode === 'force') setBusy(true)
      try {
        const next = mode === 'sync' ? await api.sync(hosts) : await api.fleet(mode === 'force')
        setFleet(next)
        setError(null)
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) onUnauthorized()
        else setError(err instanceof Error ? err.message : 'NO CARRIER.')
      } finally {
        running.current = false
        setBusy(false)
      }
    },
    [hosts, onUnauthorized],
  )

  useEffect(() => {
    void run('sync')
    const timer = window.setInterval(() => void run('poll'), POLL_MS)
    return () => window.clearInterval(timer)
  }, [run])

  const addHost = useCallback((name: string, url: string, access: SshAccess | null) => {
    setHosts((list) => [...list, { id: crypto.randomUUID(), name, url, paused: false, access }])
  }, [])

  const removeHost = useCallback((id: string) => setHosts((list) => list.filter((host) => host.id !== id)), [])

  const togglePause = useCallback(
    (id: string) => setHosts((list) => list.map((host) => (host.id === id ? { ...host, paused: !host.paused } : host))),
    [],
  )

  const refresh = useCallback(() => run('force'), [run])

  return { hosts, fleet, busy, error, addHost, removeHost, togglePause, refresh }
}

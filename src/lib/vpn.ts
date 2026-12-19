import { useEffect, useMemo, useState } from 'react'

import { seedTunnels } from '../content'
import { api } from './api'
import { load, save } from './storage'
import type { HostLocation, Tunnel } from './types'

export const TUNNELS_KEY = 'phosphor.vpn'

/**
 * Tunnels are the operator's, like the machine list: they live in this
 * browser. Only public keys and connection details are stored; private keys
 * stay in the page's memory for the visit.
 */
export function useTunnels() {
  const [tunnels, setTunnels] = useState<Tunnel[]>(() => {
    const saved = load<Tunnel[]>(TUNNELS_KEY, [])
    return saved.length > 0 ? saved : seedTunnels
  })

  useEffect(() => save(TUNNELS_KEY, tunnels), [tunnels])

  const add = (tunnel: Tunnel) => setTunnels((list) => [...list, tunnel])

  const update = (id: string, patch: Partial<Tunnel>) =>
    setTunnels((list) => list.map((tunnel) => (tunnel.id === id ? { ...tunnel, ...patch } : tunnel)))

  const remove = (id: string) => setTunnels((list) => list.filter((tunnel) => tunnel.id !== id))

  const toggle = (id: string) =>
    setTunnels((list) => list.map((tunnel) => (tunnel.id === id ? { ...tunnel, enabled: !tunnel.enabled } : tunnel)))

  return { tunnels, add, update, remove, toggle }
}

/** DNS + location for each tunnel endpoint, resolved by the Worker. */
export function useEndpointInfo(endpoints: string[]) {
  const [info, setInfo] = useState<Record<string, HostLocation>>({})
  const key = useMemo(() => endpoints.join('|'), [endpoints])

  useEffect(() => {
    const list = key ? key.split('|').filter(Boolean) : []
    if (list.length === 0) return
    let alive = true
    void api
      .vpnResolve(list)
      .then((result) => {
        if (alive) setInfo(result.resolved)
      })
      .catch(() => {
        // A failed lookup leaves the endpoint row as "NOT RESOLVED".
      })
    return () => {
      alive = false
    }
  }, [key])

  return info
}

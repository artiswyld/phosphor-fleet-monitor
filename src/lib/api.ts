import type { FleetResponse, Host, LogLevel, LogResponse, VpnResolveResponse } from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  })
  const data: unknown = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `REQUEST FAILED (${response.status})`
    throw new ApiError(message, response.status)
  }
  return data as T
}

export const api = {
  session: () => request<{ authed: boolean; defaultPassword: boolean }>('/api/auth/session'),
  login: (password: string) => request<{ ok: true }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  fleet: (force = false) => request<FleetResponse>(`/api/fleet${force ? '?force=1' : ''}`),
  sync: (hosts: Host[]) => request<FleetResponse>('/api/fleet/sync', { method: 'POST', body: JSON.stringify({ hosts }) }),
  log: (level: LogLevel | 'all' = 'all', limit = 200) =>
    request<LogResponse>(`/api/log?level=${level}&limit=${limit}`),
  vpnResolve: (endpoints: string[]) =>
    request<VpnResolveResponse>('/api/vpn/resolve', { method: 'POST', body: JSON.stringify({ endpoints }) }),
}

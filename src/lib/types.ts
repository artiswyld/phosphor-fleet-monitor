// Shapes shared by the Worker API and the dashboard.

export type HostStatus = 'up' | 'down' | 'paused' | 'pending'

export type Check = {
  at: number
  ok: boolean
  status: number | null
  /** Total time from request to the last byte we read. */
  ms: number
  /** Time to the response headers (first byte of the response). */
  ttfb: number | null
  /** Payload size: content-length when sent, otherwise bytes read (capped). */
  bytes: number | null
  server?: string
  ctype?: string
  redirected?: boolean
  error?: string
}

/** Where to reach a machine over SSH/SFTP. Every field is optional in practice. */
export type SshAccess = {
  user: string
  host: string
  port: number
  path: string
}

export type Host = {
  id: string
  name: string
  url: string
  paused: boolean
  access?: SshAccess | null
}

/** Resolved from DNS + a geo lookup; cached for a few hours per hostname. */
export type HostLocation = {
  ip: string
  city?: string
  region?: string
  country?: string
  countryCode?: string
  isp?: string
  /** True for RFC1918 / loopback addresses: no public geo data exists. */
  lan?: boolean
  at: number
  error?: string
}

export type Latency = { min: number; avg: number; max: number; p95: number; jitter: number | null }

export type Metrics = {
  checks: number
  ok: number
  /** Consecutive checks in the current state (up or down). */
  streak: number
  /** Average time to first byte, ms. */
  ttfb: number | null
  /** Average payload size, bytes. */
  bytes: number | null
  redirects: number
}

export type HostView = Host & {
  status: HostStatus
  lastCheck: Check | null
  history: Check[]
  uptime: number | null
  latency: Latency | null
  metrics: Metrics
  location: HostLocation | null
}

export type FleetSummary = {
  total: number
  up: number
  down: number
  paused: number
  avgLatency: number | null
  checks: number
  uptime: number | null
  slowest: { name: string; ms: number } | null
  countries: { code: string; count: number }[]
}

export type FleetResponse = {
  hosts: HostView[]
  summary: FleetSummary
  checkedAt: number
  pollAfter: number
}

export type LogLevel = 'info' | 'warn' | 'error' | 'auth'

export type LogEntry = {
  id: number
  at: number
  level: LogLevel
  scope: string
  message: string
}

export type LogResponse = {
  /** Newest first. */
  entries: LogEntry[]
  counts: Record<LogLevel, number>
  total: number
  pollAfter: number
}

/** One WireGuard tunnel: what the client config and the server stanza need. */
export type Tunnel = {
  id: string
  name: string
  interface: string
  /** The client's address on the tunnel, e.g. 10.7.0.2/32. */
  address: string
  /** host:port of the VPN server, e.g. vpn.example.com:51820. */
  endpoint: string
  serverKey: string
  clientKey: string
  presharedKey: string
  allowedIps: string
  dns: string
  mtu: string
  keepalive: string
  enabled: boolean
}

export type TunnelStatus = 'configured' | 'incomplete' | 'off'

export type TunnelView = Tunnel & { status: TunnelStatus }

export type VpnResolveResponse = { resolved: Record<string, HostLocation> }

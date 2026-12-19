import type { Check, FleetResponse, Host, HostLocation, HostView } from '../lib/types'
import { isHttpUrl } from '../lib/url'
import { forget, locateNow } from './geo'
import { log } from './log'

const MAX_HISTORY = 60
const MAX_HOSTS = 50
const MIN_INTERVAL_MS = 15_000
const TIMEOUT_MS = 8_000
/** Stop reading a payload past this many bytes; the size is a metric, not a copy. */
const MAX_READ = 256_000
export const POLL_AFTER_MS = 20_000

type Entry = { host: Host; history: Check[]; lastAt: number; running: boolean; location: HostLocation | null }

// The fleet lives in this isolate's memory. The dashboard owns the list and
// re-syncs it on load, so a Worker restart only costs the check history.
const entries = new Map<string, Entry>()

export function hostnameOf(url: string) {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

function cleanAccess(raw: unknown): Host['access'] {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const user = typeof value.user === 'string' ? value.user.trim().slice(0, 64) : ''
  const host = typeof value.host === 'string' ? value.host.trim().slice(0, 253) : ''
  const path = typeof value.path === 'string' ? value.path.trim().slice(0, 512) : ''
  const rawPort = typeof value.port === 'number' ? value.port : Number(value.port)
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort < 65_536 ? Math.round(rawPort) : 22
  return host ? { user, host, port, path } : null
}

function cleanHost(raw: unknown): Host | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const id = typeof value.id === 'string' ? value.id.trim().slice(0, 64) : ''
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 48) : ''
  const url = typeof value.url === 'string' ? value.url.trim().slice(0, 2048) : ''
  if (!id || !name || !isHttpUrl(url)) return null
  return { id, name, url, paused: value.paused === true, access: cleanAccess(value.access) }
}

/** Make the Worker's list match the dashboard's, keeping history by id. */
export function reconcile(raw: unknown) {
  const list = (Array.isArray(raw) ? raw : [])
    .map(cleanHost)
    .filter((host): host is Host => host !== null)
    .slice(0, MAX_HOSTS)
  const keep = new Set(list.map((host) => host.id))
  const watched = new Set([...entries.values()].map((entry) => hostnameOf(entry.host.url)).filter(Boolean))
  for (const [id, entry] of [...entries]) {
    if (!keep.has(id)) {
      entries.delete(id)
      log('warn', 'FLEET', `${entry.host.name} REMOVED FROM THE WATCH LIST`)
    }
  }
  for (const host of list) {
    const entry = entries.get(host.id)
    if (!entry) {
      entries.set(host.id, { host, history: [], lastAt: 0, running: false, location: null })
      log('info', 'FLEET', `${host.name} ADDED / ${host.url}`)
      continue
    }
    if (entry.host.paused !== host.paused) log('info', 'FLEET', `${host.name} ${host.paused ? 'PAUSED' : 'RESUMED'}`)
    if (entry.host.url !== host.url) {
      log('info', 'FLEET', `${host.name} ENDPOINT NOW ${host.url}`)
      entry.history = []
      entry.lastAt = 0
      entry.location = null
    }
    entry.host = host
  }

  // A failed lookup backs off until its endpoint changes, so a hostname that
  // left the watch list (removed, or pointed somewhere else) starts clean.
  const inUse = new Set(list.map((host) => hostnameOf(host.url)).filter(Boolean))
  for (const hostname of watched) if (!inUse.has(hostname)) forget(hostname)
}

function describe(error: unknown, signal: AbortSignal) {
  if (signal.aborted) return `TIMED OUT AFTER ${TIMEOUT_MS / 1000}S`
  const message = error instanceof Error ? error.message : String(error)
  if (/certificate|tls|ssl/i.test(message)) return `TLS FAILED: ${message}`
  if (/resolve|dns|name not/i.test(message)) return `DNS FAILED: ${message}`
  // workerd reports a failed name lookup or refused connection this way.
  if (/internal error/i.test(message)) return 'CONNECTION FAILED: DNS, TLS OR REFUSED'
  return message.toUpperCase()
}

/**
 * Read the body to learn the payload size. A declared content-length wins, so
 * large pages are never downloaded just to measure them.
 */
async function payloadSize(response: Response) {
  const declared = Number(response.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > 0) {
    try {
      await response.body?.cancel()
    } catch {
      // Already consumed.
    }
    return declared
  }
  if (!response.body) return 0
  const reader = response.body.getReader()
  let total = 0
  try {
    while (total < MAX_READ) {
      const { done, value } = await reader.read()
      if (done) break
      total += value?.byteLength ?? 0
    }
  } catch {
    // A broken body still tells us the headers arrived; keep what we counted.
  } finally {
    try {
      await reader.cancel()
    } catch {
      // Already closed.
    }
  }
  return total
}

async function probe(host: Host): Promise<Check> {
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(host.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { accept: '*/*', 'user-agent': 'PhosphorMonitor/1.0' },
    })
    const ttfb = Date.now() - started
    const ok = response.status >= 200 && response.status < 400
    const bytes = await payloadSize(response)
    const ms = Date.now() - started
    return {
      at: started,
      ok,
      status: response.status,
      ms,
      ttfb,
      bytes,
      server: response.headers.get('server') ?? undefined,
      ctype: response.headers.get('content-type')?.split(';')[0].trim() || undefined,
      redirected: response.redirected,
      error: ok ? undefined : `HTTP ${response.status} ${response.statusText}`.trim(),
    }
  } catch (error) {
    const ms = Date.now() - started
    return {
      at: started,
      ok: false,
      status: null,
      ms,
      ttfb: null,
      bytes: null,
      error: describe(error, controller.signal),
    }
  } finally {
    clearTimeout(timer)
  }
}

function record(entry: Entry, check: Check) {
  const before = entry.history[entry.history.length - 1]
  entry.history.push(check)
  if (entry.history.length > MAX_HISTORY) entry.history.splice(0, entry.history.length - MAX_HISTORY)
  entry.lastAt = Date.now()
  if (!before) {
    log(check.ok ? 'info' : 'error', 'CHECK', `${entry.host.name} FIRST CHECK ${check.ok ? 'PASSED' : 'FAILED'}`)
  } else if (before.ok !== check.ok) {
    log(
      check.ok ? 'info' : 'error',
      'CHECK',
      check.ok
        ? `${entry.host.name} RECOVERED AFTER ${check.ms}MS`
        : `${entry.host.name} WENT DOWN / ${check.error ?? `HTTP ${check.status}`}`,
    )
  }
}

async function run(entry: Entry) {
  if (entry.running) return
  entry.running = true
  try {
    record(entry, await probe(entry.host))
  } finally {
    entry.running = false
  }
}

async function watchLocation(entry: Entry) {
  const hostname = hostnameOf(entry.host.url)
  if (!hostname) return
  entry.location = await locateNow(hostname)
}

async function sweepDue(force: boolean) {
  const now = Date.now()
  const list = [...entries.values()]
  await Promise.all([
    ...list.map(watchLocation),
    ...list
      .filter((entry) => !entry.host.paused && (force || now - entry.lastAt >= MIN_INTERVAL_MS))
      .map(run),
  ])
}

function percentile(sorted: number[], fraction: number) {
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)
  return sorted[Math.max(0, index)]
}

const mean = (values: number[]) =>
  values.length > 0 ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null

function viewOf(entry: Entry): HostView {
  const last = entry.history[entry.history.length - 1] ?? null
  const passed = entry.history.filter((check) => check.ok)
  const sorted = passed.map((check) => check.ms).sort((a, b) => a - b)

  let jitter: number | null = null
  if (passed.length > 1) {
    let total = 0
    for (let i = 1; i < passed.length; i++) total += Math.abs(passed[i].ms - passed[i - 1].ms)
    jitter = Math.round(total / (passed.length - 1))
  }

  let streak = 0
  for (let i = entry.history.length - 1; i >= 0; i--) {
    if (entry.history[i].ok === (last?.ok ?? false)) streak += 1
    else break
  }

  return {
    ...entry.host,
    status: entry.host.paused ? 'paused' : !last ? 'pending' : last.ok ? 'up' : 'down',
    lastCheck: last,
    history: entry.history,
    uptime: entry.history.length > 0 ? passed.length / entry.history.length : null,
    latency:
      sorted.length > 0
        ? {
            min: sorted[0],
            avg: mean(sorted) ?? sorted[0],
            max: sorted[sorted.length - 1],
            p95: percentile(sorted, 0.95),
            jitter,
          }
        : null,
    metrics: {
      checks: entry.history.length,
      ok: passed.length,
      streak,
      ttfb: mean(passed.map((check) => check.ttfb).filter((value): value is number => typeof value === 'number')),
      bytes: mean(passed.map((check) => check.bytes).filter((value): value is number => typeof value === 'number')),
      redirects: passed.filter((check) => check.redirected).length,
    },
    location: entry.location,
  }
}

export function snapshot(): FleetResponse {
  const hosts = [...entries.values()].map(viewOf)
  const latencies = hosts.map((host) => host.latency?.avg).filter((ms): ms is number => typeof ms === 'number')
  const checks = hosts.reduce((sum, host) => sum + host.metrics.checks, 0)
  const passed = hosts.reduce((sum, host) => sum + host.metrics.ok, 0)
  const slowest = hosts
    .filter((host) => host.status !== 'paused' && host.latency !== null)
    .sort((a, b) => (b.latency?.avg ?? 0) - (a.latency?.avg ?? 0))[0]

  const byCountry = new Map<string, number>()
  for (const host of hosts) {
    const code = host.location?.countryCode
    if (code) byCountry.set(code, (byCountry.get(code) ?? 0) + 1)
  }

  return {
    hosts,
    summary: {
      total: hosts.length,
      up: hosts.filter((host) => host.status === 'up').length,
      down: hosts.filter((host) => host.status === 'down').length,
      paused: hosts.filter((host) => host.status === 'paused').length,
      avgLatency: mean(latencies),
      checks,
      uptime: checks > 0 ? passed / checks : null,
      slowest: slowest && slowest.latency ? { name: slowest.name, ms: slowest.latency.avg } : null,
      countries: [...byCountry]
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
    },
    checkedAt: hosts.reduce((latest, host) => Math.max(latest, host.lastCheck?.at ?? 0), 0),
    pollAfter: POLL_AFTER_MS,
  }
}

export async function sweep(force: boolean) {
  await sweepDue(force)
  return snapshot()
}

export async function sweepHost(id: string) {
  const entry = entries.get(id)
  if (entry && !entry.host.paused) await run(entry)
  return snapshot()
}

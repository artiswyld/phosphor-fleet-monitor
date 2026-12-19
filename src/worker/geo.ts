import type { HostLocation } from '../lib/types'
import { log } from './log'

// A Worker cannot see the IP a fetch connected to, so the location comes from
// two public lookups: DNS over HTTPS for the A record, then a keyless geo API
// for that address. Both are cached per hostname, so a sweep costs nothing
// after the first resolution.
const TTL = 6 * 60 * 60 * 1000
/** First retry after a failed lookup; every further failure doubles the wait. */
const FAIL_TTL = 5 * 60 * 1000
const MAX_FAIL_TTL = 6 * 60 * 60 * 1000

const cache = new Map<string, HostLocation>()
const pending = new Map<string, Promise<HostLocation>>()
/** A failing hostname is logged once and then backs off, so it cannot spam the log. */
const failures = new Map<string, { attempts: number; until: number }>()

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/
const LAN = /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/

function isLan(ip: string) {
  return LAN.test(ip) || ip === '::1' || /^f[cd]/i.test(ip)
}

export function locationFor(hostname: string): HostLocation | null {
  const hit = cache.get(hostname)
  if (!hit) return null
  if (hit.error) {
    const failure = failures.get(hostname)
    return failure && Date.now() < failure.until ? hit : null
  }
  return Date.now() - hit.at < TTL ? hit : null
}

/** Drop a hostname's cache and backoff: a changed endpoint starts clean. */
export function forget(hostname: string) {
  cache.delete(hostname)
  failures.delete(hostname)
  pending.delete(hostname)
}

const minutes = (ms: number) => `${Math.round(ms / 60_000)}M`

/** External lookups get a hard deadline so a slow provider cannot stall a sweep. */
async function timed(url: string, init?: RequestInit) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4_000)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function resolveA(hostname: string) {
  const response = await timed(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`,
    { headers: { accept: 'application/dns-json' } },
  )
  if (!response.ok) throw new Error(`DNS LOOKUP FAILED (${response.status})`)
  const data = (await response.json()) as { Answer?: { type: number; data: string }[] }
  const record = data.Answer?.find((answer) => answer.type === 1)?.data
  if (!record) throw new Error('NO A RECORD FOR THIS HOST')
  return record
}

type Geo = { city?: string; region?: string; country?: string; countryCode?: string; isp?: string }

async function geolocate(ip: string): Promise<Geo> {
  const primary = await timed(`https://ipwho.is/${encodeURIComponent(ip)}`).catch(() => null)
  if (primary?.ok) {
    const data = (await primary.json()) as {
      success?: boolean
      country?: string
      country_code?: string
      region?: string
      city?: string
      connection?: { isp?: string }
    }
    if (data.success !== false) {
      return {
        country: data.country,
        countryCode: data.country_code,
        region: data.region,
        city: data.city,
        isp: data.connection?.isp,
      }
    }
  }
  const fallback = await timed(`https://ipapi.co/${encodeURIComponent(ip)}/json/`)
  if (!fallback.ok) throw new Error(`GEO LOOKUP FAILED (${fallback.status})`)
  const data = (await fallback.json()) as {
    city?: string
    region?: string
    country_name?: string
    country_code?: string
    org?: string
    error?: boolean
  }
  if (data.error) throw new Error('GEO LOOKUP FAILED')
  return { city: data.city, region: data.region, country: data.country_name, countryCode: data.country_code, isp: data.org }
}

async function locate(hostname: string): Promise<HostLocation> {
  const ip = IPV4.test(hostname) ? hostname : await resolveA(hostname)
  if (isLan(ip)) return { ip, lan: true, at: Date.now() }
  return { ip, ...(await geolocate(ip)), at: Date.now() }
}

/**
 * Resolve a hostname, sharing one in-flight lookup between callers. The result
 * is cached, so only the first sweep for a machine waits on the network.
 */
export function locateNow(hostname: string): Promise<HostLocation> {
  const known = locationFor(hostname)
  if (known) return Promise.resolve(known)
  const running = pending.get(hostname)
  if (running) return running
  const task = locate(hostname)
    .then((location) => {
      cache.set(hostname, location)
      failures.delete(hostname)
      const place = [location.city, location.region, location.country].filter(Boolean).join(', ')
      log('info', 'GEO', `${hostname} → ${location.lan ? 'PRIVATE NETWORK' : place || 'UNKNOWN'} (${location.ip})`)
      return location
    })
    .catch((error: unknown) => {
      const message = (error instanceof Error ? error.message : 'LOOKUP FAILED').toUpperCase()
      const location: HostLocation = { ip: '', at: Date.now(), error: message }
      cache.set(hostname, location)

      const attempts = (failures.get(hostname)?.attempts ?? 0) + 1
      const wait = Math.min(FAIL_TTL * 2 ** (attempts - 1), MAX_FAIL_TTL)
      failures.set(hostname, { attempts, until: Date.now() + wait })
      // One line per failing endpoint. Later retries stay quiet until the
      // endpoint changes or a lookup finally succeeds.
      if (attempts === 1) log('warn', 'GEO', `${hostname} LOCATION UNKNOWN / ${message} — RETRY IN ${minutes(wait)}`)
      return location
    })
    .finally(() => pending.delete(hostname))
  pending.set(hostname, task)
  return task
}

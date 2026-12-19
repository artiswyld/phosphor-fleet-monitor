import { Hono, type Context, type MiddlewareHandler } from 'hono'

import {
  allowAttempt,
  clearAttempts,
  clearCookie,
  issueSession,
  noteFailure,
  passwordFor,
  readSession,
  samePassword,
  secretFor,
  sessionCookie,
  tokenFrom,
  usingDevPassword,
} from './auth'
import type { HostLocation } from '../lib/types'
import { reconcile, sweep, sweepHost } from './fleet'
import { locateNow } from './geo'
import { log, readLog } from './log'

// The Worker in front of the static site. API routes live under /api; every
// other path falls through to the built assets (single-page-application mode).
type Env = {
  ASSETS: Fetcher
  MONITOR_PASSWORD?: string
  SESSION_SECRET?: string
}
type Ctx = { Bindings: Env }

const app = new Hono<Ctx>()

const isHttps = (url: string) => new URL(url).protocol === 'https:'
const clientIp = (c: Context<Ctx>) => c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local'

async function authed(c: Context<Ctx>) {
  return readSession(secretFor(c.env), tokenFrom(c.req.header('cookie')))
}

const guard: MiddlewareHandler<Ctx> = async (c, next) => {
  if (!(await authed(c))) return c.json({ error: 'SIGN IN FIRST.' }, 401)
  await next()
}

app.get('/api/health', (c) => c.json({ ok: true }))

app.get('/api/auth/session', async (c) => c.json({ authed: await authed(c), defaultPassword: usingDevPassword(c.env) }))

app.post('/api/auth/login', async (c) => {
  const ip = clientIp(c)
  if (!allowAttempt(ip)) return c.json({ error: 'TOO MANY ATTEMPTS. WAIT A FEW MINUTES.' }, 429)
  const body = await c.req.json<{ password?: unknown }>().catch(() => ({}) as { password?: unknown })
  const password = typeof body.password === 'string' ? body.password : ''
  if (!password || !(await samePassword(password, passwordFor(c.env)))) {
    noteFailure(ip)
    log('warn', 'AUTH', `FAILED SIGN-IN FROM ${ip}`)
    return c.json({ error: 'ACCESS DENIED. CHECK THE PASSWORD.' }, 401)
  }
  clearAttempts(ip)
  const token = await issueSession(secretFor(c.env))
  c.header('Set-Cookie', sessionCookie(token, isHttps(c.req.url)))
  log('auth', 'AUTH', `OPERATOR SIGNED IN FROM ${ip}`)
  return c.json({ ok: true })
})

app.post('/api/auth/logout', (c) => {
  c.header('Set-Cookie', clearCookie(isHttps(c.req.url)))
  log('auth', 'AUTH', 'OPERATOR SIGNED OUT')
  return c.json({ ok: true })
})

app.get('/api/fleet', guard, async (c) => c.json(await sweep(c.req.query('force') === '1')))

// The dashboard owns the machine list; this reconciles the Worker to it.
app.post('/api/fleet/sync', guard, async (c) => {
  const body = await c.req.json<{ hosts?: unknown }>().catch(() => ({}) as { hosts?: unknown })
  reconcile(body.hosts)
  return c.json(await sweep(false))
})

app.post('/api/hosts/:id/check', guard, async (c) => c.json(await sweepHost(c.req.param('id'))))

/** DNS + location for WireGuard endpoints (host:port, IPv6 bracketed). */
app.post('/api/vpn/resolve', guard, async (c) => {
  const body = await c.req.json<{ endpoints?: unknown }>().catch(() => ({}) as { endpoints?: unknown })
  const list = (Array.isArray(body.endpoints) ? body.endpoints : [])
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 20)
  const resolved: Record<string, HostLocation> = {}
  await Promise.all(
    list.map(async (endpoint) => {
      const host = endpointHost(endpoint)
      if (host) resolved[endpoint] = await locateNow(host)
    }),
  )
  return c.json({ resolved })
})

function endpointHost(endpoint: string) {
  if (endpoint.startsWith('[')) {
    const end = endpoint.indexOf(']')
    return end > 0 ? endpoint.slice(1, end) : ''
  }
  return endpoint.split(':')[0]?.trim() ?? ''
}

// The monitor's own activity log: sign-ins, fleet edits, outages and geo lookups.
app.get('/api/log', guard, (c) => {
  const rawLevel = c.req.query('level')
  const level = rawLevel === 'info' || rawLevel === 'warn' || rawLevel === 'error' || rawLevel === 'auth' ? rawLevel : 'all'
  const rawLimit = Number(c.req.query('limit') ?? '200')
  const limit = Number.isFinite(rawLimit) ? Math.min(400, Math.max(20, Math.round(rawLimit))) : 200
  return c.json(readLog(limit, level))
})

app.all('/api/*', (c) => c.json({ error: 'NOT FOUND' }, 404))

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default app

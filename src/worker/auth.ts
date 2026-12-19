// One operator, one password, one signed cookie. MONITOR_PASSWORD and
// SESSION_SECRET come from the environment; the fallbacks only exist so a
// fresh checkout runs locally before .dev.vars is created.

const COOKIE = 'ph_session'
const SESSION_SECONDS = 60 * 60 * 24 * 7
const DEV_PASSWORD = 'phosphor'
const DEV_SECRET = 'phosphor-dev-only-secret'
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000
const MAX_ATTEMPTS = 8

const encoder = new TextEncoder()

type AuthEnv = { MONITOR_PASSWORD?: string; SESSION_SECRET?: string }

export function passwordFor(env: AuthEnv) {
  return env.MONITOR_PASSWORD?.trim() || DEV_PASSWORD
}

export function usingDevPassword(env: AuthEnv) {
  return !env.MONITOR_PASSWORD?.trim()
}

export function secretFor(env: AuthEnv) {
  return env.SESSION_SECRET?.trim() || DEV_SECRET
}

function b64url(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function unb64url(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function key(secret: string) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

async function digest(value: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

/** Compare two secrets without leaking where they differ. */
export async function samePassword(given: string, expected: string) {
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  let diff = a.length ^ b.length
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export async function issueSession(secret: string) {
  const payload = `v1.${Math.floor(Date.now() / 1000) + SESSION_SECONDS}`
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(payload))
  return `${payload}.${b64url(new Uint8Array(signature))}`
}

export async function readSession(secret: string, token: string | undefined) {
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return false
  const expiry = Number(parts[1])
  if (!Number.isFinite(expiry) || expiry * 1000 <= Date.now()) return false
  try {
    const signature = unb64url(parts[2])
    return await crypto.subtle.verify('HMAC', await key(secret), signature, encoder.encode(`${parts[0]}.${parts[1]}`))
  } catch {
    return false
  }
}

export function tokenFrom(cookie: string | undefined) {
  if (!cookie) return undefined
  for (const part of cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
  return undefined
}

export function sessionCookie(token: string, secure: boolean) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure ? '; Secure' : ''}`
}

export function clearCookie(secure: boolean) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`
}

type Attempt = { failures: number; resetAt: number }

// Per-isolate throttle: enough to make guessing useless without a database.
const attempts = new Map<string, Attempt>()

export function allowAttempt(ip: string) {
  const record = attempts.get(ip)
  if (!record) return true
  if (Date.now() > record.resetAt) {
    attempts.delete(ip)
    return true
  }
  return record.failures < MAX_ATTEMPTS
}

export function noteFailure(ip: string) {
  const record = attempts.get(ip)
  const now = Date.now()
  if (!record || now > record.resetAt) attempts.set(ip, { failures: 1, resetAt: now + ATTEMPT_WINDOW_MS })
  else record.failures += 1
}

export function clearAttempts(ip: string) {
  attempts.delete(ip)
}

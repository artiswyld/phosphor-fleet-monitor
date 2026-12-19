import type { LogEntry, LogLevel, LogResponse } from '../lib/types'

// The monitor's own log: sign-ins, fleet edits, status changes and geo
// lookups. It lives in this isolate's memory, like the check history.
const MAX = 400

let seq = 0
const entries: LogEntry[] = []

export function log(level: LogLevel, scope: string, message: string) {
  entries.push({ id: ++seq, at: Date.now(), level, scope, message })
  if (entries.length > MAX) entries.splice(0, entries.length - MAX)
}

export function readLog(limit: number, level: LogLevel | 'all'): LogResponse {
  const counts: Record<LogLevel, number> = { info: 0, warn: 0, error: 0, auth: 0 }
  for (const entry of entries) counts[entry.level] += 1
  const filtered = level === 'all' ? entries : entries.filter((entry) => entry.level === level)
  return {
    entries: filtered.slice(-limit).reverse(),
    counts,
    total: entries.length,
    pollAfter: 5_000,
  }
}

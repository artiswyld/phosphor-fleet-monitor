import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { Banner } from '../components/Banner'
import { DotRule, Leader } from '../components/Leader'
import { Frame } from '../components/Frame'
import { Logo } from '../components/Logo'
import { TLink } from '../components/TLink'
import { activity, banner } from '../content'
import { ApiError, api } from '../lib/api'
import { cx } from '../lib/cx'
import { useSession } from '../lib/session'
import type { LogEntry, LogLevel, LogResponse } from '../lib/types'
import { useTitle } from '../lib/useTitle'

type Filter = LogLevel | 'all'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: activity.all },
  { id: 'info', label: activity.info },
  { id: 'warn', label: activity.warn },
  { id: 'error', label: activity.error },
  { id: 'auth', label: activity.auth },
]

const clock = (at: number) => new Date(at).toISOString().slice(11, 19)

/** The monitor's own activity log, read from the Worker every five seconds. */
export function Log() {
  useTitle('LOG')
  const navigate = useNavigate()
  const { logout } = useSession()
  const onUnauthorized = useCallback(() => {
    void logout().finally(() => navigate('/login', { replace: true }))
  }, [logout, navigate])

  const [filter, setFilter] = useState<Filter>('all')
  const [data, setData] = useState<LogResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const next = await api.log(filter)
        if (!alive) return
        setData(next)
        setError(null)
      } catch (err) {
        if (!alive) return
        if (err instanceof ApiError && err.status === 401) onUnauthorized()
        else setError(err instanceof Error ? err.message : 'NO CARRIER.')
      }
    }
    void tick()
    const timer = window.setInterval(() => void tick(), 5000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [filter, onUnauthorized])

  return (
    <Frame wide>
      <h1 className="sr-only">Monitor activity log</h1>

      <div className="flex items-stretch gap-4 sm:gap-6">
        <Logo className="hidden h-[118px] w-[118px] shrink-0 self-center sm:block" />
        <Banner title={banner.title} right="LIVE / 5S" lines={[activity.title, activity.note]} className="min-w-0 flex-1" />
      </div>

      <section aria-label="Activity log" className="flex min-w-0 flex-col gap-2">
        <Leader className="text-body" right={<TLink to="/" className="text-body">← FLEET</TLink>}>
          {activity.kicker}
        </Leader>
        <div className="flex flex-wrap items-center gap-2 text-body">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
              className={cx(
                'focus-ring min-h-10 border-2 px-2 text-micro leading-none',
                filter === option.id ? 'border-ph bg-ph text-ph-ink [text-shadow:none]' : 'border-ph-faint hover:border-ph hover:bg-ph/15',
              )}
            >
              {option.label}
              {data ? ` ${option.id === 'all' ? data.total : data.counts[option.id]}` : ''}
            </button>
          ))}
        </div>
        <DotRule />
        {error && <p className="m-0 text-body">! {error}</p>}
        {data && data.entries.length === 0 ? (
          <div className="flex flex-col gap-1 border-2 border-dashed border-ph-faint px-4 py-5">
            <p className="m-0 text-lead">&gt; {activity.empty}</p>
            <p className="m-0 text-body text-ph-dim">{activity.emptyHint}</p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {data?.entries.map((entry) => <LogRow key={entry.id} entry={entry} />)}
          </ul>
        )}
      </section>
    </Frame>
  )
}

function LogRow({ entry }: { entry: LogEntry }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-ph-faint/40 px-2 py-1.5 text-body last:border-0">
      <span className="text-ph-dim">{clock(entry.at)}</span>
      <LevelTag level={entry.level} />
      <span className="text-ph-dim">[{entry.scope}]</span>
      <span className="min-w-0 flex-1 break-words">{entry.message}</span>
    </li>
  )
}

function LevelTag({ level }: { level: LogLevel }) {
  return (
    <span
      className={cx(
        'px-1 text-micro leading-tight',
        level === 'error' && 'bg-ph text-ph-ink [text-shadow:none]',
        level === 'warn' && 'border border-ph',
        level === 'auth' && 'border border-ph-dim text-ph-dim',
        level === 'info' && 'text-ph-dim',
      )}
    >
      {level.toUpperCase()}
    </span>
  )
}

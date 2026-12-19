import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { Banner } from '../components/Banner'
import { Button } from '../components/Button'
import { CopyButton } from '../components/CopyButton'
import { Empty } from '../components/Empty'
import { Field } from '../components/Field'
import { Frame } from '../components/Frame'
import { KeyCap } from '../components/KeyCap'
import { DotRule, Leader } from '../components/Leader'
import { Logo } from '../components/Logo'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { Sparkline } from '../components/Sparkline'
import { Spinner } from '../components/Spinner'
import { StatusTag } from '../components/StatusTag'
import { TLink } from '../components/TLink'
import { banner, fleet as copy } from '../content'
import { cx } from '../lib/cx'
import { pendingViews, useFleet } from '../lib/fleet'
import { isTypingTarget, overlayOpen } from '../lib/motion'
import { useSession } from '../lib/session'
import { accessFor, placeOf, sftpCommand, sftpUri, sshCommand, sshUri } from '../lib/ssh'
import type { HostView, SshAccess } from '../lib/types'
import { isHttpUrl } from '../lib/url'
import { useTitle } from '../lib/useTitle'

const clock = (at: number) => `${new Date(at).toISOString().slice(11, 19)}Z`
const ago = (at: number) => `${Math.max(0, Math.round((Date.now() - at) / 1000))}S AGO`

function bytesFmt(bytes: number | null) {
  if (bytes === null) return '--'
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

const pct = (value: number | null) => (value === null ? '--' : `${Math.round(value * 100)}%`)

export function Dashboard() {
  useTitle('FLEET')
  const navigate = useNavigate()
  const { logout } = useSession()
  const onUnauthorized = useCallback(() => {
    void logout().finally(() => navigate('/login', { replace: true }))
  }, [logout, navigate])
  const { hosts, fleet, busy, error, addHost, removeHost, togglePause, refresh } = useFleet(onUnauthorized)

  const [sel, setSel] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [sshUser, setSshUser] = useState('')
  const [sshHost, setSshHost] = useState('')
  const [sshPort, setSshPort] = useState('22')
  const [sftpPath, setSftpPath] = useState('')
  const [formError, setFormError] = useState<string>()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [])

  const views = useMemo<HostView[]>(() => fleet?.hosts ?? pendingViews(hosts), [fleet, hosts])

  const selected = views.find((view) => view.id === sel) ?? views[0] ?? null
  const summary = fleet?.summary ?? null

  const openAdd = useCallback(() => {
    setName('')
    setUrl('')
    setSshUser('')
    setSshHost('')
    setSshPort('22')
    setSftpPath('')
    setFormError(undefined)
    setAddOpen(true)
  }, [])

  const closeAdd = useCallback(() => {
    setAddOpen(false)
    setFormError(undefined)
  }, [])

  const save = () => {
    const trimmedName = name.trim()
    const trimmedUrl = url.trim()
    if (!trimmedName) {
      setFormError(copy.nameError)
      return
    }
    if (!isHttpUrl(trimmedUrl)) {
      setFormError(copy.urlError)
      return
    }
    let fallbackHost = trimmedUrl
    try {
      fallbackHost = new URL(trimmedUrl).hostname
    } catch {
      // isHttpUrl already passed, so this cannot happen; keep the raw string.
    }
    const port = Number(sshPort)
    const access: SshAccess = {
      user: sshUser.trim(),
      host: sshHost.trim() || fallbackHost,
      port: Number.isFinite(port) && port > 0 && port < 65_536 ? Math.round(port) : 22,
      path: sftpPath.trim(),
    }
    addHost(trimmedName.toUpperCase(), trimmedUrl, access)
    setAddOpen(false)
    setFormError(undefined)
  }

  const confirmRemove = () => {
    if (selected) removeHost(selected.id)
    setRemoveOpen(false)
    setSel(null)
  }

  // Fleet-only keys. Global keys (C F K G L ?) live in App.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (overlayOpen() || isTypingTarget(event) || addOpen || removeOpen) return
      const key = event.key.toLowerCase()
      if (key === 'r') {
        event.preventDefault()
        void refresh()
      } else if (key === 'a') {
        event.preventDefault()
        openAdd()
      } else if (key === 'p' && selected) {
        event.preventDefault()
        togglePause(selected.id)
      } else if (key === 'x' && selected) {
        event.preventDefault()
        setRemoveOpen(true)
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (views.length === 0) return
        event.preventDefault()
        const index = Math.max(0, views.findIndex((view) => view.id === selected?.id))
        const step = event.key === 'ArrowDown' ? 1 : -1
        setSel(views[(index + step + views.length) % views.length].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [addOpen, removeOpen, openAdd, refresh, selected, togglePause, views])

  const sweepAge = fleet?.checkedAt ? `${Math.max(0, Math.round((now - fleet.checkedAt) / 1000))}S AGO` : 'WAITING'
  const lines = summary
    ? [
        `${summary.up} OF ${summary.total} ENDPOINTS ANSWERING.`,
        summary.down > 0 ? `${summary.down} DOWN / ${summary.paused} PAUSED. OPEN THE ROW BELOW.` : `NOTHING DOWN. ${summary.paused} PAUSED.`,
        'ARROWS TO SELECT. R TO CHECK NOW. ? FOR EVERY KEY.',
      ]
    : ['LINKING TO THE FLEET...']

  return (
    <Frame wide>
      <h1 className="sr-only">Fleet monitor: {summary?.total ?? hosts.length} machines</h1>

      <div className="flex items-stretch gap-4 sm:gap-6">
        <Logo className="hidden h-[118px] w-[118px] shrink-0 self-center sm:block" />
        <Banner title={banner.title} right={banner.right} lines={lines} className="min-w-0 flex-1" />
      </div>

      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_268px]">
        <section aria-label="Machines" className="flex min-w-0 flex-col gap-1">
          <Leader className="text-body" right={<span className="text-ph-dim">{busy ? <Spinner label="Checking" /> : sweepAge}</span>}>
            {copy.kicker}
          </Leader>
          <div className="hidden gap-3 px-2 text-micro text-ph-dim md:grid md:grid-cols-[1.6rem_minmax(0,1fr)_6rem_4rem_5rem_7rem]">
            <span>#</span>
            <span>MACHINE / ENDPOINT</span>
            <span>STATUS</span>
            <span>LATENCY</span>
            <span>UPTIME</span>
            <span>CHECKS</span>
          </div>
          <DotRule />
          <div className="flex flex-col">
            {views.map((view, index) => (
              <FleetRow
                key={view.id}
                index={index}
                host={view}
                active={selected?.id === view.id}
                onSelect={() => setSel(view.id)}
              />
            ))}
          </div>
          {views.length === 0 && <Empty title={copy.empty}>{copy.emptyHint}</Empty>}
          {error && <p className="m-0 mt-2 text-body">! {error}</p>}
        </section>

        <aside aria-label="Fleet summary" className="flex flex-col gap-3">
          <Panel tone="faint" title="SUMMARY">
            <div className="flex flex-col gap-0.5 p-3 text-body">
              <Stat label="MACHINES" value={summary?.total ?? hosts.length} />
              <Stat label="NOMINAL" value={summary?.up ?? '--'} />
              <Stat label="DOWN" value={summary?.down ?? '--'} />
              <Stat label="PAUSED" value={summary?.paused ?? '--'} />
              <Stat label="AVG LATENCY" value={summary?.avgLatency == null ? '--' : `${summary.avgLatency}MS`} />
              <Stat label="UPTIME" value={pct(summary?.uptime ?? null)} />
              <Stat label="CHECKS" value={summary?.checks ?? '--'} />
              <Stat label="SLOWEST" value={summary?.slowest ? `${summary.slowest.name} ${summary.slowest.ms}MS` : '--'} />
              <Stat label="LAST SWEEP" value={sweepAge} />
            </div>
          </Panel>
          {summary && summary.countries.length > 0 && (
            <Panel tone="faint" title="LOCATIONS">
              <div className="flex flex-col gap-0.5 p-3 text-body">
                {summary.countries.map((country) => (
                  <Stat key={country.code} label={country.code} value={country.count} />
                ))}
              </div>
            </Panel>
          )}
          <div className="flex flex-col items-start text-body">
            <LegendRow label={copy.checkNow} k="R" onClick={() => void refresh()} />
            <LegendRow label={copy.add} k="A" onClick={openAdd} />
            <LegendRow
              label={selected?.paused ? copy.resume : copy.pause}
              k="P"
              onClick={() => selected && togglePause(selected.id)}
            />
            <LegendRow label={copy.remove} k="X" onClick={() => selected && setRemoveOpen(true)} />
            <TLink to="/portal" className="focus-ring flex min-h-10 items-center gap-2 px-1 hover:bg-ph/15 lg:min-h-7">
              ACCESS PORTAL <KeyCap k="G" />
            </TLink>
            <TLink to="/log" className="focus-ring flex min-h-10 items-center gap-2 px-1 hover:bg-ph/15 lg:min-h-7">
              ACTIVITY LOG <KeyCap k="L" />
            </TLink>
          </div>
        </aside>
      </div>

      {selected && (
        <Detail
          host={selected}
          busy={busy}
          onCheck={() => void refresh()}
          onPause={() => togglePause(selected.id)}
          onRemove={() => setRemoveOpen(true)}
        />
      )}

      <Modal
        open={addOpen}
        onClose={closeAdd}
        title={copy.addTitle}
        wide
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={closeAdd}>
              {copy.cancel}
            </Button>
            <Button size="sm" variant="fill" onClick={save}>
              {copy.save}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label={copy.nameLabel}
            value={name}
            placeholder="WORKSTATION"
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value)
              setFormError(undefined)
            }}
          />
          <Field
            label={copy.urlLabel}
            value={url}
            placeholder="https://machine.example.com/health"
            autoComplete="off"
            spellCheck={false}
            help={copy.urlHelp}
            error={formError}
            onChange={(event) => {
              setUrl(event.target.value)
              setFormError(undefined)
            }}
          />
          <div className="flex flex-col gap-3 border-t-2 border-ph-faint pt-3">
            <p className="m-0 text-body">{copy.accessTitle}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={copy.sshUser}
                value={sshUser}
                placeholder="operator"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setSshUser(event.target.value)}
              />
              <Field
                label={copy.sshHost}
                value={sshHost}
                placeholder="machine.example.com"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setSshHost(event.target.value)}
              />
              <Field
                label={copy.sshPort}
                value={sshPort}
                inputMode="numeric"
                placeholder="22"
                autoComplete="off"
                onChange={(event) => setSshPort(event.target.value)}
              />
              <Field
                label={copy.sftpPath}
                value={sftpPath}
                placeholder="/srv"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setSftpPath(event.target.value)}
              />
            </div>
            <p className="m-0 text-body text-ph-dim">{copy.accessHelp}</p>
          </div>
        </div>
      </Modal>

      <Modal
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={`${copy.removeTitle} / ${selected?.name ?? ''}`}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setRemoveOpen(false)}>
              {copy.cancel}
            </Button>
            <Button size="sm" variant="fill" onClick={confirmRemove}>
              {copy.remove}
            </Button>
          </div>
        }
      >
        <p className="m-0 text-lead">{copy.removeText}</p>
        <p className="m-0 mt-2 break-all text-body text-ph-dim">{selected?.url}</p>
      </Modal>
    </Frame>
  )
}

function FleetRow({ host, index, active, onSelect }: { host: HostView; index: number; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cx(
        'focus-ring grid w-full grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-2 py-2 text-left',
        'md:grid-cols-[1.6rem_minmax(0,1fr)_6rem_4rem_5rem_7rem]',
        active ? 'bg-ph text-ph-ink [text-shadow:none]' : 'hover:bg-ph/15',
      )}
    >
      <span className={cx('text-body', active ? 'text-ph-ink/70' : 'text-ph-dim')}>{String(index + 1).padStart(2, '0')}</span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-lead uppercase">{host.name}</span>
        <span className={cx('truncate text-micro', active ? 'text-ph-ink/70' : 'text-ph-dim')}>
          {host.url}
          {host.location && ` · ${placeOf(host.location)}`}
        </span>
      </span>
      <span className="justify-self-end md:justify-self-start">
        <StatusTag status={host.status} active={active} />
      </span>
      <span className="hidden text-body md:block">{host.lastCheck ? `${host.lastCheck.ms}MS` : '--'}</span>
      <span className="hidden text-body md:block">{host.uptime === null ? '--' : `${Math.round(host.uptime * 100)}%`}</span>
      <span className="hidden md:block">
        <Sparkline
          values={host.history.filter((check) => check.ok).map((check) => check.ms)}
          className={active ? 'text-ph-ink' : 'text-ph'}
        />
      </span>
    </button>
  )
}

function Detail({
  host,
  busy,
  onCheck,
  onPause,
  onRemove,
}: {
  host: HostView
  busy: boolean
  onCheck: () => void
  onPause: () => void
  onRemove: () => void
}) {
  const last = host.lastCheck
  const tls = last?.error && /TLS|SSL|CERTIFICATE/i.test(last.error) ? 'FAILED' : host.url.startsWith('https://') ? 'HTTPS OK' : 'PLAIN HTTP'
  const passed = host.history.filter((check) => check.ok).length
  const access = accessFor(host)
  const location = host.location

  return (
    <Panel tone="faint" title={host.name} aside={<StatusTag status={host.status} />} aria-label={`Details for ${host.name}`}>
      <div className="grid gap-x-8 gap-y-4 p-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-0.5 text-body">
          <Stat label="ENDPOINT" value={<span className="break-all">{host.url}</span>} />
          <Stat label="LAST CHECK" value={last ? `${clock(last.at)} / ${ago(last.at)}` : 'NEVER'} />
          <Stat label="RESPONSE" value={last ? `${last.status ?? 'ERR'} / ${last.ms}MS` : '--'} />
          <Stat label="TLS" value={tls} />
          <Stat label="SERVER" value={last?.server ?? '--'} />
          <Stat label="PAYLOAD" value={bytesFmt(last?.bytes ?? null)} />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 text-body">
          <Stat label="UPTIME" value={`${pct(host.uptime)} OF ${host.history.length}`} />
          <Stat label="LATENCY" value={host.latency ? `${host.latency.min} / ${host.latency.avg} / ${host.latency.max} MS` : '--'} />
          <Stat label="P95 / JITTER" value={host.latency ? `${host.latency.p95}MS / ${host.latency.jitter ?? 0}MS` : '--'} />
          <Stat label="TTFB" value={host.metrics.ttfb === null ? '--' : `${host.metrics.ttfb}MS`} />
          <Stat label="STREAK" value={`${host.metrics.streak} ${last?.ok ? 'PASS' : 'FAIL'}`} />
          <Stat label="REDIRECTS" value={host.metrics.redirects} />
        </div>

        <div className="flex min-w-0 flex-col gap-0.5 text-body lg:col-span-2">
          <Stat
            label="LOCATION"
            value={
              !location
                ? 'RESOLVING...'
                : location.error
                  ? location.error
                  : [location.city, location.region, location.country].filter(Boolean).join(', ') || (location.lan ? 'PRIVATE NETWORK' : 'UNKNOWN')
            }
          />
          <Stat
            label="ADDRESS / ISP"
            value={location?.ip ? `${location.ip}${location.isp ? ` / ${location.isp}` : ''}` : '--'}
          />
        </div>

        <div className="flex flex-col gap-1 lg:col-span-2">
          <span className="text-micro text-ph-dim">
            LAST {host.history.length} CHECKS / OLDEST FIRST
          </span>
          <div
            className="flex h-4 items-stretch gap-[2px]"
            role="img"
            aria-label={`${passed} of ${host.history.length} checks passed`}
          >
            {host.history.length === 0 ? (
              <span className="flex-1 border-2 border-dashed border-ph-faint" />
            ) : (
              host.history.map((check, i) => (
                <span key={i} className={cx('flex-1', check.ok ? 'bg-ph' : 'border-2 border-ph bg-[var(--ph-ink)]')} />
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 lg:col-span-2">
          <span className="text-micro text-ph-dim">{copy.access}</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body">
            <a
              href={sshUri(access)}
              title={sshCommand(access)}
              className="focus-ring underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph"
            >
              SSH {access.user ? `${access.user}@` : ''}
              {access.host}
            </a>
            <a
              href={sftpUri(access)}
              title={sftpCommand(access)}
              className="focus-ring underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph"
            >
              SFTP
            </a>
            <CopyButton text={sshCommand(access)} label={copy.copySsh} />
            <CopyButton text={sftpCommand(access)} label={copy.copySftp} />
          </div>
          <code className="break-all text-micro text-ph-dim">{sshCommand(access)}</code>
        </div>

        {last && !last.ok && <p className="m-0 break-words text-body lg:col-span-2">! {last.error ?? `HTTP ${last.status}`}</p>}
        <div className="flex flex-wrap gap-2 lg:col-span-2">
          <Button size="sm" onClick={onCheck} loading={busy}>
            {copy.checkNow} [R]
          </Button>
          <Button size="sm" variant="ghost" onClick={onPause}>
            {host.paused ? copy.resume : copy.pause} [P]
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove}>
            {copy.remove} [X]
          </Button>
        </div>
      </div>
    </Panel>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-end gap-2">
      <span className="shrink-0 text-ph-dim">{label}</span>
      <span className="leader" aria-hidden="true" />
      <span className="min-w-0 text-right">{value}</span>
    </div>
  )
}

function LegendRow({ label, k, onClick }: { label: string; k: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="focus-ring flex min-h-10 items-center gap-2 px-1 text-left hover:bg-ph/15 lg:min-h-7">
      <span>{label}</span>
      <KeyCap k={k} />
    </button>
  )
}

import { useEffect, useMemo, useState, type ReactNode } from 'react'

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
import { Qr } from '../components/Qr'
import { TLink } from '../components/TLink'
import { banner, vpn as copy } from '../content'
import { cx } from '../lib/cx'
import { isTypingTarget, overlayOpen } from '../lib/motion'
import { placeOf } from '../lib/ssh'
import { useTerminal } from '../lib/terminal'
import type { HostLocation, Tunnel, TunnelStatus, TunnelView } from '../lib/types'
import { useTitle } from '../lib/useTitle'
import { useEndpointInfo, useTunnels } from '../lib/vpn'
import {
  clientConfig,
  downloadConfig,
  endpointHost,
  fileName,
  generateKeyPair,
  publicKeyOf,
  randomKey,
  serverStanza,
  shortKey,
} from '../lib/wg'

type Form = {
  name: string
  interface: string
  address: string
  endpoint: string
  serverKey: string
  allowedIps: string
  dns: string
  mtu: string
  keepalive: string
  privateKey: string
}

const blankForm: Form = {
  name: '',
  interface: 'wg0',
  address: '10.7.0.2/32',
  endpoint: '',
  serverKey: '',
  allowedIps: '0.0.0.0/0, ::/0',
  dns: '1.1.1.1',
  mtu: '1420',
  keepalive: '25',
  privateKey: '',
}

const statusOf = (tunnel: Tunnel): TunnelStatus =>
  !tunnel.enabled ? 'off' : tunnel.serverKey && tunnel.clientKey && tunnel.endpoint ? 'configured' : 'incomplete'

const LABEL: Record<TunnelStatus, string> = { configured: 'CONFIGURED', incomplete: 'INCOMPLETE', off: 'OFF' }

/** Each tag says what it is about: the files, never a live link. */
const TAG_NOTE: Record<TunnelStatus, string> = {
  configured: copy.tagNote,
  incomplete: copy.tagNoteIncomplete,
  off: copy.tagNoteOff,
}

/**
 * CONFIGURED is about the files only: endpoint, server key and client key are
 * present. The Worker cannot carry UDP, so it never claims a tunnel is up.
 */
export function Vpn() {
  useTitle('VPN')
  const { notify } = useTerminal()
  const { tunnels, add, update, remove, toggle } = useTunnels()

  const [sel, setSel] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [form, setForm] = useState<Form>(blankForm)
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [privateKeys, setPrivateKeys] = useState<Record<string, string>>({})

  const endpoints = useMemo(() => tunnels.map((tunnel) => tunnel.endpoint).filter(Boolean), [tunnels])
  const info = useEndpointInfo(endpoints)
  const views = useMemo<TunnelView[]>(
    () => tunnels.map((tunnel) => ({ ...tunnel, status: statusOf(tunnel) })),
    [tunnels],
  )
  const selected = views.find((view) => view.id === sel) ?? views[0] ?? null

  const set = (patch: Partial<Form>) => {
    setForm((current) => ({ ...current, ...patch }))
    setFormError(undefined)
  }

  const openAdd = () => {
    setEditingId(null)
    setForm(blankForm)
    setFormError(undefined)
    setAddOpen(true)
  }

  const openEdit = (tunnel: Tunnel) => {
    setEditingId(tunnel.id)
    setForm({
      name: tunnel.name,
      interface: tunnel.interface,
      address: tunnel.address,
      endpoint: tunnel.endpoint,
      serverKey: tunnel.serverKey,
      allowedIps: tunnel.allowedIps,
      dns: tunnel.dns,
      mtu: tunnel.mtu,
      keepalive: tunnel.keepalive,
      privateKey: '',
    })
    setFormError(undefined)
    setAddOpen(true)
  }

  const save = async () => {
    const name = form.name.trim()
    const endpoint = form.endpoint.trim()
    if (!name) {
      setFormError(copy.nameError)
      return
    }
    if (!endpointHost(endpoint)) {
      setFormError(copy.endpointError)
      return
    }
    setBusy(true)
    const privateKey = form.privateKey.trim()
    let clientKey = ''
    if (privateKey) {
      try {
        clientKey = await publicKeyOf(privateKey)
      } catch (error) {
        setBusy(false)
        setFormError(error instanceof Error ? error.message : copy.keyError)
        return
      }
    }

    const existing = editingId ? tunnels.find((item) => item.id === editingId) : undefined
    const nextClientKey = privateKey ? clientKey : existing?.clientKey ?? ''
    const nextPreshared = existing?.presharedKey ?? ''
    const nextEnabled = existing?.enabled ?? true
    const id = editingId ?? crypto.randomUUID()

    const tunnel: Tunnel = {
      id,
      name: name.toUpperCase(),
      interface: form.interface.trim() || 'wg0',
      address: form.address.trim(),
      endpoint,
      serverKey: form.serverKey.trim(),
      clientKey: nextClientKey,
      presharedKey: nextPreshared,
      allowedIps: form.allowedIps.trim(),
      dns: form.dns.trim(),
      mtu: form.mtu.trim(),
      keepalive: form.keepalive.trim(),
      enabled: nextEnabled,
    }

    if (editingId) {
      update(editingId, tunnel)
      if (privateKey) setPrivateKeys((keys) => ({ ...keys, [editingId]: privateKey }))
      notify('TUNNEL UPDATED')
    } else {
      add(tunnel)
      if (privateKey) setPrivateKeys((keys) => ({ ...keys, [tunnel.id]: privateKey }))
      notify('TUNNEL ADDED')
    }
    setBusy(false)
    setAddOpen(false)
    setSel(id)
  }

  const generate = async (tunnel: TunnelView) => {
    try {
      const pair = await generateKeyPair()
      setPrivateKeys((keys) => ({ ...keys, [tunnel.id]: pair.privateKey }))
      update(tunnel.id, { clientKey: pair.publicKey, presharedKey: tunnel.presharedKey || randomKey() })
      notify('KEYPAIR GENERATED / DOWNLOAD THE CONFIG NOW')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'KEY GENERATION FAILED')
    }
  }

  const download = (tunnel: TunnelView) => {
    downloadConfig(fileName(tunnel), clientConfig(tunnel, privateKeys[tunnel.id] ?? ''))
    notify('CONFIG DOWNLOADED')
  }

  const confirmRemove = () => {
    if (selected) remove(selected.id)
    setRemoveOpen(false)
    setSel(null)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (overlayOpen() || isTypingTarget(event) || addOpen || removeOpen) return
      const key = event.key.toLowerCase()
      if (key === 'a') {
        event.preventDefault()
        openAdd()
      } else if (key === 'p' && selected) {
        event.preventDefault()
        toggle(selected.id)
      } else if (key === 'e' && selected) {
        event.preventDefault()
        openEdit(selected)
      } else if (key === 'x' && selected) {
        event.preventDefault()
        setRemoveOpen(true)
      } else if (key === 'd' && selected) {
        event.preventDefault()
        download(selected)
      } else if (key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (views.length === 0) return
        event.preventDefault()
        const index = Math.max(0, views.findIndex((view) => view.id === selected?.id))
        const step = event.key === 'ArrowDown' ? 1 : -1
        setSel(views[(index + step + views.length) % views.length].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const configured = views.filter((view) => view.status === 'configured').length
  const incomplete = views.filter((view) => view.status === 'incomplete').length
  const off = views.filter((view) => view.status === 'off').length

  return (
    <Frame wide>
      <h1 className="sr-only">WireGuard console: {views.length} tunnels</h1>

      <div className="flex items-stretch gap-4 sm:gap-6">
        <Logo className="hidden h-[118px] w-[118px] shrink-0 self-center sm:block" />
        <Banner title={`${banner.title} / VPN`} right="WIREGUARD / CONFIG BUILDER" lines={[copy.title, copy.note]} className="min-w-0 flex-1" />
      </div>

      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_268px]">
        <section aria-label="WireGuard tunnels" className="flex min-w-0 flex-col gap-1">
          <Leader className="text-body" right={<TLink to="/" className="text-body">← FLEET</TLink>}>
            {copy.kicker}
          </Leader>
          <div className="hidden gap-3 px-2 text-micro text-ph-dim md:grid md:grid-cols-[1.6rem_minmax(0,1fr)_minmax(0,1fr)_7rem]">
            <span>#</span>
            <span>TUNNEL / ENDPOINT</span>
            <span>INTERFACE</span>
            <span>CONFIG</span>
          </div>
          <DotRule />
          <div className="flex flex-col">
            {views.map((view, index) => (
              <button
                key={view.id}
                type="button"
                onClick={() => setSel(view.id)}
                aria-pressed={selected?.id === view.id}
                className={cx(
                  'focus-ring grid w-full grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-2 py-2 text-left md:grid-cols-[1.6rem_minmax(0,1fr)_minmax(0,1fr)_7rem]',
                  selected?.id === view.id ? 'bg-ph text-ph-ink [text-shadow:none]' : 'hover:bg-ph/15',
                )}
              >
                <span className={cx('text-body', selected?.id === view.id ? 'text-ph-ink/70' : 'text-ph-dim')}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate text-lead uppercase">{view.name}</span>
                  <span className={cx('truncate text-micro', selected?.id === view.id ? 'text-ph-ink/70' : 'text-ph-dim')}>
                    {view.endpoint}
                    {info[view.endpoint] && !info[view.endpoint].error && ` · ${placeOf(info[view.endpoint])}`}
                  </span>
                </span>
                <span className="hidden truncate text-body md:block">
                  {view.interface} / {view.address}
                </span>
                <span className="justify-self-end md:justify-self-start">
                  <Tag status={view.status} active={selected?.id === view.id} />
                </span>
              </button>
            ))}
          </div>
          {views.length === 0 && <Empty title={copy.empty}>{copy.emptyHint}</Empty>}
        </section>

        <aside aria-label="VPN summary" className="flex flex-col gap-3">
          <Panel tone="faint" title="SUMMARY">
            <div className="flex flex-col gap-0.5 p-3 text-body">
              <Stat label="TUNNELS" value={views.length} />
              <Stat label="CONFIGURED" value={configured} />
              <Stat label="INCOMPLETE" value={incomplete} />
              <Stat label="OFF" value={off} />
              <Stat label="RESOLVED" value={endpoints.filter((endpoint) => info[endpoint] && !info[endpoint].error).length} />
            </div>
            <p className="m-0 border-t-2 border-ph-faint px-3 py-2 text-micro text-ph-dim">{copy.statusNote}</p>
          </Panel>
          <div className="flex flex-col items-start text-body">
            <LegendRow label={copy.add} k="A" onClick={openAdd} />
            <LegendRow label={copy.edit} k="E" onClick={() => selected && openEdit(selected)} />
            <LegendRow label={copy.pause} k="P" onClick={() => selected && toggle(selected.id)} />
            <LegendRow label={copy.download} k="D" onClick={() => selected && download(selected)} />
            <LegendRow label={copy.remove} k="X" onClick={() => selected && setRemoveOpen(true)} />
          </div>
          <p className="m-0 text-body text-ph-dim">{copy.handoff}</p>
        </aside>
      </div>

      {selected && (
        <Detail
          tunnel={selected}
          privateKey={privateKeys[selected.id] ?? ''}
          info={info[selected.endpoint] ?? null}
          onGenerate={() => void generate(selected)}
          onDownload={() => download(selected)}
          onToggle={() => toggle(selected.id)}
          onEdit={() => openEdit(selected)}
          onRemove={() => setRemoveOpen(true)}
        />
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingId ? copy.editTitle : copy.addTitle}
        wide
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAddOpen(false)}>
              {copy.cancel}
            </Button>
            <Button size="sm" variant="fill" onClick={() => void save()} loading={busy}>
              {copy.save}
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={copy.nameLabel} value={form.name} placeholder="HOME VPN" autoComplete="off" onChange={(event) => set({ name: event.target.value })} />
          <Field label={copy.interfaceLabel} value={form.interface} placeholder="wg0" autoComplete="off" onChange={(event) => set({ interface: event.target.value })} />
          <Field
            label={copy.endpointLabel}
            value={form.endpoint}
            placeholder="vpn.example.com:51820"
            autoComplete="off"
            spellCheck={false}
            help={copy.endpointHelp}
            error={formError}
            onChange={(event) => set({ endpoint: event.target.value })}
          />
          <Field label={copy.addressLabel} value={form.address} placeholder="10.7.0.2/32" autoComplete="off" spellCheck={false} onChange={(event) => set({ address: event.target.value })} />
          <Field
            label={copy.serverKeyLabel}
            value={form.serverKey}
            placeholder="BASE64 PUBLIC KEY"
            autoComplete="off"
            spellCheck={false}
            className="sm:col-span-2"
            onChange={(event) => set({ serverKey: event.target.value })}
          />
          <Field label={copy.allowedLabel} value={form.allowedIps} placeholder="0.0.0.0/0, ::/0" autoComplete="off" spellCheck={false} onChange={(event) => set({ allowedIps: event.target.value })} />
          <Field label={copy.dnsLabel} value={form.dns} placeholder="1.1.1.1" autoComplete="off" spellCheck={false} onChange={(event) => set({ dns: event.target.value })} />
          <Field label={copy.mtuLabel} value={form.mtu} placeholder="1420" inputMode="numeric" autoComplete="off" onChange={(event) => set({ mtu: event.target.value })} />
          <Field label={copy.keepaliveLabel} value={form.keepalive} placeholder="25" inputMode="numeric" autoComplete="off" onChange={(event) => set({ keepalive: event.target.value })} />
          <Field
            label={copy.privateKeyLabel}
            value={form.privateKey}
            placeholder={editingId ? 'LEAVE BLANK TO KEEP CURRENT KEY' : 'LEAVE BLANK TO GENERATE'}
            autoComplete="off"
            spellCheck={false}
            type="password"
            help={editingId ? copy.privateKeyKeep : copy.privateKeyHelp}
            className="sm:col-span-2"
            onChange={(event) => set({ privateKey: event.target.value })}
          />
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
        <p className="m-0 mt-2 break-all text-body text-ph-dim">{selected?.endpoint}</p>
      </Modal>
    </Frame>
  )
}

function Detail({
  tunnel,
  privateKey,
  info,
  onGenerate,
  onDownload,
  onToggle,
  onEdit,
  onRemove,
}: {
  tunnel: TunnelView
  privateKey: string
  info: HostLocation | null
  onGenerate: () => void
  onDownload: () => void
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const config = clientConfig(tunnel, privateKey)
  const stanza = serverStanza(tunnel)

  return (
    <Panel
      tone="faint"
      title={tunnel.name}
      aside={
        <span className="flex flex-col items-end gap-0.5">
          <Tag status={tunnel.status} />
          <span className="text-micro text-ph-dim">{TAG_NOTE[tunnel.status]}</span>
        </span>
      }
      aria-label={`WireGuard tunnel ${tunnel.name}`}
    >
      <div className="grid gap-x-8 gap-y-4 p-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-0.5 text-body">
          <Stat label="ENDPOINT" value={<span className="break-all">{tunnel.endpoint}</span>} />
          <Stat label="INTERFACE" value={`${tunnel.interface} / ${tunnel.address || '--'}`} />
          <Stat label="ALLOWED IPS" value={<span className="break-all">{tunnel.allowedIps || '--'}</span>} />
          <Stat label="DNS" value={tunnel.dns || '--'} />
          <Stat label="MTU" value={tunnel.mtu || '--'} />
          <Stat label="KEEPALIVE" value={tunnel.keepalive || '--'} />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 text-body">
          <Stat label={copy.serverKey} value={shortKey(tunnel.serverKey)} />
          <Stat label={copy.clientKey} value={shortKey(tunnel.clientKey)} />
          <Stat label={copy.preshared} value={shortKey(tunnel.presharedKey)} />
          <Stat label="ENDPOINT IP" value={info?.ip || copy.unresolved} />
          <Stat label="LOCATION" value={info ? placeOf(info) : copy.unresolved} />
          <Stat label="ISP" value={info?.isp ?? '--'} />
        </div>

        <div className="flex min-w-0 flex-col gap-1 lg:col-span-2">
          <span className="text-micro text-ph-dim">{copy.config}</span>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <pre className="scroll-ph m-0 max-h-64 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-all border-2 border-ph-faint p-2 text-micro">
              {config}
            </pre>
            <QrBlock value={config} name={tunnel.name} ready={privateKey !== ''} />
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={config} label={copy.copyConfig} />
            <Button size="sm" onClick={onDownload}>
              {copy.download}
            </Button>
            <Button size="sm" variant="line" onClick={onGenerate}>
              {copy.generate}
            </Button>
          </div>
          <p className="m-0 text-body text-ph-dim">! {privateKey ? copy.privateNote : copy.noPrivate}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-1 lg:col-span-2">
          <span className="text-micro text-ph-dim">{copy.server}</span>
          <pre className="scroll-ph m-0 overflow-auto whitespace-pre-wrap break-all border-2 border-ph-faint p-2 text-micro">
            {stanza}
          </pre>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={stanza} label={copy.copyServer} />
            <Button size="sm" variant="ghost" onClick={onToggle}>
              {tunnel.enabled ? copy.pause : copy.resume} [P]
            </Button>
            <Button size="sm" variant="ghost" onClick={onEdit}>
              {copy.edit} [E]
            </Button>
            <Button size="sm" variant="ghost" onClick={onRemove}>
              {copy.remove} [X]
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  )
}

/** The phone import: a QR of the exact client config, or why there isn't one. */
function QrBlock({ value, name, ready }: { value: string; name: string; ready: boolean }) {
  if (!ready) {
    return (
      <div className="flex w-full flex-col gap-1 border-2 border-dashed border-ph-faint p-2 text-micro text-ph-dim sm:w-48">
        <span>{copy.qr}</span>
        <span className="m-0">{copy.qrNoKey}</span>
      </div>
    )
  }
  return (
    <figure className="m-0 flex w-full flex-col gap-1 sm:w-48">
      <span className="text-micro text-ph-dim">{copy.qr}</span>
      <Qr value={value} label={`${name} WireGuard client config`} className="w-full border-2 border-ph-faint" />
      <figcaption className="flex flex-col gap-0.5 text-micro text-ph-dim">
        <span>{copy.qrCaption}</span>
        <span>{copy.qrHelp}</span>
      </figcaption>
    </figure>
  )
}

function Tag({ status, active }: { status: TunnelStatus; active?: boolean }) {
  const label = LABEL[status]
  if (active) {
    return <span className="inline-flex h-6 items-center border-2 border-ph-ink px-1.5 text-micro leading-none text-ph-ink [text-shadow:none]">{label}</span>
  }
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center px-1.5 text-micro leading-none',
        status === 'configured' && 'bg-ph text-ph-ink [text-shadow:none]',
        status === 'incomplete' && 'border-2 border-ph bg-[var(--ph-ink)] text-ph shadow-glow-sm',
        status === 'off' && 'border-2 border-ph-faint text-ph-dim',
      )}
    >
      {label}
    </span>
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

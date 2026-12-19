import { useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router'

import { Banner } from '../components/Banner'
import { CopyButton } from '../components/CopyButton'
import { DotRule, Leader } from '../components/Leader'
import { Frame } from '../components/Frame'
import { Logo } from '../components/Logo'
import { TLink } from '../components/TLink'
import { banner, portal as copy } from '../content'
import { cx } from '../lib/cx'
import { pendingViews, useFleet } from '../lib/fleet'
import { useSession } from '../lib/session'
import { accessFor, placeOf, sftpCommand, sftpUri, sshCommand, sshUri } from '../lib/ssh'
import type { HostView } from '../lib/types'
import { useTitle } from '../lib/useTitle'

/**
 * Every machine's way in, on one screen: an ssh:// and an sftp:// link plus the
 * exact command line. The browser hands those links to this computer's SSH
 * client; the Worker never holds a shell.
 */
export function Portal() {
  useTitle('ACCESS')
  const navigate = useNavigate()
  const { logout } = useSession()
  const onUnauthorized = useCallback(() => {
    void logout().finally(() => navigate('/login', { replace: true }))
  }, [logout, navigate])
  const { hosts, fleet, error } = useFleet(onUnauthorized)
  const views = useMemo<HostView[]>(() => fleet?.hosts ?? pendingViews(hosts), [fleet, hosts])

  return (
    <Frame wide>
      <h1 className="sr-only">Remote access portal</h1>

      <div className="flex items-stretch gap-4 sm:gap-6">
        <Logo className="hidden h-[118px] w-[118px] shrink-0 self-center sm:block" />
        <Banner title={banner.title} right={copy.kicker} lines={[copy.title, copy.note]} className="min-w-0 flex-1" />
      </div>

      <section aria-label="SSH and SFTP endpoints" className="flex min-w-0 flex-col gap-1">
        <Leader className="text-body" right={<TLink to="/" className="text-body">← FLEET</TLink>}>
          {copy.kicker}
        </Leader>
        <div className="hidden gap-3 px-2 text-micro text-ph-dim md:grid md:grid-cols-[1.6rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_9rem]">
          <span>#</span>
          <span>{copy.machine}</span>
          <span>{copy.ssh}</span>
          <span>{copy.sftp}</span>
          <span>{copy.location}</span>
        </div>
        <DotRule />
        {views.length === 0 ? (
          <p className="m-0 border-2 border-dashed border-ph-faint px-4 py-5 text-lead">&gt; {copy.empty}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {views.map((host, index) => (
              <AccessRow key={host.id} host={host} index={index} />
            ))}
          </ul>
        )}
        {error && <p className="m-0 mt-2 text-body">! {error}</p>}
      </section>

      <p className="m-0 text-body text-ph-dim">{copy.emptyHint}</p>
    </Frame>
  )
}

function AccessRow({ host, index }: { host: HostView; index: number }) {
  const access = accessFor(host)
  return (
    <li className="flex flex-col gap-1 border-b border-ph-faint/40 px-2 py-2 last:border-0 md:grid md:grid-cols-[1.6rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_9rem] md:items-center md:gap-3">
      <span className="text-body text-ph-dim">{String(index + 1).padStart(2, '0')}</span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-lead uppercase">{host.name}</span>
        <span className="truncate text-micro text-ph-dim">{host.url}</span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <a
          href={sshUri(access)}
          title={sshCommand(access)}
          className="focus-ring break-all underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph"
        >
          {access.user ? `${access.user}@` : ''}
          {access.host}
          {access.port !== 22 ? `:${access.port}` : ''}
        </a>
        <CopyButton text={sshCommand(access)} label="CP" />
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <a
          href={sftpUri(access)}
          title={sftpCommand(access)}
          className="focus-ring break-all underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph"
        >
          {access.path || '/'}
        </a>
        <CopyButton text={sftpCommand(access)} label="CP" />
      </span>
      <span className={cx('text-body', host.location?.error ? 'text-ph-dim' : '')}>{placeOf(host.location)}</span>
    </li>
  )
}

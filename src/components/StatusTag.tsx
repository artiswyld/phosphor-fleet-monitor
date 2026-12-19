import { cx } from '../lib/cx'
import type { HostStatus } from '../lib/types'

const LABEL: Record<HostStatus, string> = { up: 'UP', down: 'DOWN', paused: 'PAUSED', pending: 'PENDING' }

/** Monochrome status pill: lit bar for up, glowing outline for down. */
export function StatusTag({ status, active }: { status: HostStatus; active?: boolean }) {
  const label = LABEL[status]
  if (active) {
    return <span className="inline-flex h-6 items-center border-2 border-ph-ink px-1.5 text-micro leading-none text-ph-ink [text-shadow:none]">{label}</span>
  }
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center px-1.5 text-micro leading-none',
        status === 'up' && 'bg-ph text-ph-ink [text-shadow:none]',
        status === 'down' && 'border-2 border-ph bg-[var(--ph-ink)] text-ph shadow-glow-sm',
        status === 'paused' && 'border-2 border-ph-faint text-ph-dim',
        status === 'pending' && 'border-2 border-ph-dim text-ph',
      )}
    >
      {label}
    </span>
  )
}

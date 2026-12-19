import { cx } from '../lib/cx'

/** Response-time bars for recent passing checks; the tallest bar is the slowest. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const recent = values.slice(-30)
  const peak = Math.max(1, ...recent)
  return (
    <span aria-hidden="true" className={cx('flex h-5 items-end gap-[2px]', className)}>
      {recent.length === 0 ? (
        <span className="h-[2px] w-full bg-current opacity-40" />
      ) : (
        recent.map((ms, i) => (
          <span
            key={i}
            className="w-[3px] bg-current"
            style={{ height: `${Math.max(10, Math.round((ms / peak) * 100))}%` }}
          />
        ))
      )}
    </span>
  )
}

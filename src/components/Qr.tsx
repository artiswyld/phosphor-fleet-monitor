import { useMemo } from 'react'
import { encode } from 'uqr'

import { cx } from '../lib/cx'

/**
 * A QR code drawn from a local encoder: the payload is turned into modules in
 * this browser and never sent anywhere. Dark modules on a light tile keep it
 * readable for phone cameras even inside the tube.
 */
export function Qr({ value, label, size = 168, className }: { value: string; label: string; size?: number; className?: string }) {
  const qr = useMemo(() => encode(value, { ecc: 'M', border: 4 }), [value])

  const path = useMemo(() => {
    let d = ''
    qr.data.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) d += `M${x} ${y}h1v1h-1z`
      })
    })
    return d
  }, [qr])

  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      width={size}
      height={size}
      role="img"
      aria-label={`QR code: ${label}`}
      shapeRendering="crispEdges"
      className={cx('block h-auto max-w-full shrink-0', className)}
    >
      <rect width={qr.size} height={qr.size} fill="#f6f1e4" />
      <path d={path} fill="#140a02" />
    </svg>
  )
}

import { useState } from 'react'

import { copyText } from '../lib/clipboard'
import { cx } from '../lib/cx'
import { useTerminal } from '../lib/terminal'

/** Copies a command line and confirms it on the tube. */
export function CopyButton({ text, label = 'COPY', className }: { text: string; label?: string; className?: string }) {
  const { notify } = useTerminal()
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      title={text}
      onClick={() => {
        void copyText(text).then((ok) => {
          notify(ok ? 'COPIED TO CLIPBOARD' : 'COPY BLOCKED BY THE BROWSER')
          setDone(ok)
          window.setTimeout(() => setDone(false), 1200)
        })
      }}
      className={cx(
        'focus-ring inline-flex min-h-10 items-center border-2 border-ph-faint px-2 text-micro leading-none hover:border-ph hover:bg-ph/15',
        done && 'border-ph bg-ph text-ph-ink [text-shadow:none]',
        className,
      )}
    >
      {done ? 'COPIED' : label}
    </button>
  )
}

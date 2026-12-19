import { brand } from '../content'
import { useTerminal } from '../lib/terminal'

export function Footer() {
  const { openOverlay } = useTerminal()
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-body">
      <p className="m-0 tracking-[0.08em]">
        <span aria-hidden="true">{'↳'} </span>
        {brand.tagline}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 text-ph-dim">
        <span>{brand.version}</span>
        <button
          type="button"
          onClick={() => openOverlay('shortcuts')}
          className="focus-ring min-h-10 underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph lg:min-h-7"
        >
          SHORTCUTS [?]
        </button>
      </div>
    </footer>
  )
}

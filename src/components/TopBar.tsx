import { useNavigate } from 'react-router'

import { brand } from '../content'
import { useSession } from '../lib/session'
import { TLink } from './TLink'

/** Status line across the top of the tube. */
export function TopBar({ showNav = true }: { showNav?: boolean }) {
  const { logout } = useSession()
  const navigate = useNavigate()
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-lead">
      <TLink to="/" className="inline-flex min-h-10 items-center !no-underline lg:min-h-8">
        <span aria-hidden="true">{'↗'}</span>
        {brand.name} / <span className="ml-2">{brand.status}</span>
      </TLink>
      {showNav && (
        <nav aria-label="Sections" className="flex flex-wrap items-center gap-x-4 text-body">
          <TLink to="/" className="min-h-10 !no-underline hover:!underline lg:min-h-8">
            FLEET
          </TLink>
          <TLink to="/portal" className="min-h-10 !no-underline hover:!underline lg:min-h-8">
            ACCESS
          </TLink>
          <TLink to="/log" className="min-h-10 !no-underline hover:!underline lg:min-h-8">
            LOG
          </TLink>
          <TLink to="/vpn" className="min-h-10 !no-underline hover:!underline lg:min-h-8">
            VPN
          </TLink>
          <button
            type="button"
            onClick={() => {
              void logout().then(() => navigate('/login', { replace: true }))
            }}
            className="focus-ring min-h-10 px-2 underline decoration-ph-faint decoration-2 underline-offset-4 hover:decoration-ph lg:min-h-8"
          >
            SIGN OUT
          </button>
        </nav>
      )}
    </header>
  )
}

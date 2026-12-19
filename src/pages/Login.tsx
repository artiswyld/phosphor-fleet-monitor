import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { AsciiArt } from '../components/AsciiArt'
import { Banner } from '../components/Banner'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { Frame } from '../components/Frame'
import { Leader } from '../components/Leader'
import { Logo } from '../components/Logo'
import { banner, login } from '../content'
import { ApiError } from '../lib/api'
import { useSession } from '../lib/session'
import { useTitle } from '../lib/useTitle'

export function Login() {
  useTitle('SIGN IN')
  const { state, login: signIn, defaultPassword } = useSession()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (state === 'in') return <Navigate to="/" replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!password) {
      setError(login.empty)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await signIn(password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'NO CARRIER. TRY AGAIN.')
      setBusy(false)
    }
  }

  return (
    <Frame nav={false}>
      <h1 className="sr-only">Sign in to the fleet monitor</h1>

      <div className="flex items-stretch gap-4 sm:gap-6">
        <Logo className="hidden h-[118px] w-[118px] shrink-0 self-center sm:block" />
        <Banner title={banner.title} right={banner.right} lines={[login.headline, login.sub]} className="min-w-0 flex-1" />
      </div>

      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Leader className="text-body">{login.kicker}</Leader>
          <Field
            label={login.label}
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            help={login.help}
            error={error}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError(undefined)
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="fill" loading={busy}>
              CONNECT
            </Button>
            <span className="text-body text-ph-dim">{login.note}</span>
          </div>
          {defaultPassword && <p className="m-0 text-body text-ph-dim">! {login.defaultPassword}</p>}
        </form>
        <AsciiArt art="key" label="A key, drawn in characters" className="hidden lg:block" />
      </div>
    </Frame>
  )
}

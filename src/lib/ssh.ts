import type { Host, HostLocation, SshAccess } from './types'

/** Stored access, or a sensible default built from the endpoint's hostname. */
export function accessFor(host: Host): SshAccess {
  if (host.access?.host) return host.access
  let hostname = host.url
  try {
    hostname = new URL(host.url).hostname
  } catch {
    // Keep the raw string; the field is only used as a label.
  }
  return { user: '', host: hostname, port: 22, path: '' }
}

export const sshTarget = (access: SshAccess) => `${access.user ? `${access.user}@` : ''}${access.host}`

export const sshUri = (access: SshAccess) => `ssh://${sshTarget(access)}:${access.port || 22}`

export function sftpUri(access: SshAccess) {
  const path = access.path ? (access.path.startsWith('/') ? access.path : `/${access.path}`) : ''
  return `sftp://${sshTarget(access)}:${access.port || 22}${path}`
}

export const sshCommand = (access: SshAccess) => `ssh -p ${access.port || 22} ${sshTarget(access)}`

export function sftpCommand(access: SshAccess) {
  const path = access.path ? ` ${access.path.startsWith('/') ? '' : '/'}${access.path}` : ''
  return `sftp -P ${access.port || 22} ${sshTarget(access)}${path}`
}

/** One short line for a table: "BERLIN, DE" or "PRIVATE NETWORK". */
export function placeOf(location: HostLocation | null | undefined) {
  if (!location) return 'RESOLVING...'
  if (location.error) return 'UNKNOWN'
  if (location.lan) return 'PRIVATE NETWORK'
  return [location.city, location.countryCode ?? location.country].filter(Boolean).join(', ') || 'UNKNOWN'
}

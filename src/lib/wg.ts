import type { Tunnel } from './types'
import { clampPrivateKey, x25519PublicKey } from './x25519'

// WireGuard config plumbing. Keys are X25519 scalars in base64, exactly like
// `wg genkey` / `wg pubkey`. Derivation uses the local ladder in x25519.ts,
// because WebCrypto's X25519 is not in every browser. Private keys never leave
// the browser: they are held in memory for the visit and only public halves
// are stored.

function bytesToB64(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function b64ToBytes(value: string) {
  const binary = atob(value)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/** 32 random bytes, base64: the right shape for a preshared key. */
export function randomKey() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return bytesToB64(bytes)
}

/** Public half of a WireGuard private key. */
export async function publicKeyOf(privateKey: string) {
  let raw: Uint8Array
  try {
    raw = b64ToBytes(privateKey.trim())
  } catch {
    throw new Error('A WIREGUARD KEY IS 32 BYTES (44 BASE64 CHARACTERS).')
  }
  if (raw.length !== 32) throw new Error('A WIREGUARD KEY IS 32 BYTES (44 BASE64 CHARACTERS).')
  return bytesToB64(x25519PublicKey(raw))
}

export async function generateKeyPair() {
  const raw = new Uint8Array(32)
  crypto.getRandomValues(raw)
  const privateKey = bytesToB64(clampPrivateKey(raw))
  return { privateKey, publicKey: bytesToB64(x25519PublicKey(raw)) }
}

/** host part of "host:port", with or without IPv6 brackets. */
export function endpointHost(endpoint: string) {
  const value = endpoint.trim()
  if (!value) return ''
  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    return end > 0 ? value.slice(1, end) : ''
  }
  return value.split(':')[0]?.trim() ?? ''
}

/** "10.7.0.2/32" → "10.7.0.2/32"; "10.7.0.2" → "10.7.0.2/32". */
function allowedForAddress(address: string) {
  const value = address.split(',')[0]?.trim()
  if (!value) return ''
  if (value.includes('/')) return value
  return value.includes(':') ? `${value}/128` : `${value}/32`
}

export function clientConfig(tunnel: Tunnel, privateKey: string) {
  const lines = ['[Interface]', `PrivateKey = ${privateKey || '<PASTE THE CLIENT PRIVATE KEY>'}`]
  if (tunnel.address) lines.push(`Address = ${tunnel.address}`)
  if (tunnel.dns) lines.push(`DNS = ${tunnel.dns}`)
  if (tunnel.mtu) lines.push(`MTU = ${tunnel.mtu}`)
  lines.push('', '[Peer]', `PublicKey = ${tunnel.serverKey || '<SERVER PUBLIC KEY>'}`)
  if (tunnel.presharedKey) lines.push(`PresharedKey = ${tunnel.presharedKey}`)
  if (tunnel.allowedIps) lines.push(`AllowedIPs = ${tunnel.allowedIps}`)
  if (tunnel.endpoint) lines.push(`Endpoint = ${tunnel.endpoint}`)
  if (tunnel.keepalive) lines.push(`PersistentKeepalive = ${tunnel.keepalive}`)
  return `${lines.join('\n')}\n`
}

/** The stanza the VPN host needs in its own wg0.conf. */
export function serverStanza(tunnel: Tunnel) {
  const lines = ['[Peer]', `# ${tunnel.name}`]
  lines.push(`PublicKey = ${tunnel.clientKey || '<CLIENT PUBLIC KEY>'}`)
  if (tunnel.presharedKey) lines.push(`PresharedKey = ${tunnel.presharedKey}`)
  const allowed = allowedForAddress(tunnel.address)
  if (allowed) lines.push(`AllowedIPs = ${allowed}`)
  return `${lines.join('\n')}\n`
}

export function fileName(tunnel: Tunnel) {
  const slug = tunnel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tunnel'
  return `${tunnel.interface || 'wg0'}-${slug}.conf`
}

export function downloadConfig(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export const shortKey = (key: string) => (key ? `${key.slice(0, 8)}…${key.slice(-4)}` : '--')

// X25519 (RFC 7748) over BigInt. WebCrypto's X25519 is missing in some
// Chromium builds, and a WireGuard console must be able to derive a public key
// from a private one everywhere. One 255-step ladder takes about a millisecond.

const P = 2n ** 255n - 19n
const A24 = 121_665n
const BASE = new Uint8Array(32)
BASE[0] = 9

const mod = (value: bigint) => ((value % P) + P) % P

function pow(base: bigint, exponent: bigint) {
  let result = 1n
  let b = mod(base)
  let e = exponent
  while (e > 0n) {
    if (e & 1n) result = mod(result * b)
    b = mod(b * b)
    e >>= 1n
  }
  return result
}

const invert = (value: bigint) => pow(value, P - 2n)

function decode(bytes: Uint8Array) {
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) | BigInt(bytes[i])
  return value
}

function encode(value: bigint) {
  const out = new Uint8Array(32)
  let rest = value
  for (let i = 0; i < 32; i++) {
    out[i] = Number(rest & 255n)
    rest >>= 8n
  }
  return out
}

/** WireGuard private keys are stored clamped, the way `wg genkey` prints them. */
export function clampPrivateKey(bytes: Uint8Array) {
  const out = bytes.slice()
  out[0] &= 248
  out[31] &= 127
  out[31] |= 64
  return out
}

function ladder(scalar: Uint8Array, u: Uint8Array) {
  const k = decode(clampPrivateKey(scalar))
  const x1 = decode(u) & ((1n << 255n) - 1n)
  let x2 = 1n
  let z2 = 0n
  let x3 = x1
  let z3 = 1n
  let swap = 0n
  for (let bit = 254; bit >= 0; bit--) {
    const kt = (k >> BigInt(bit)) & 1n
    swap ^= kt
    if (swap === 1n) {
      ;[x2, x3] = [x3, x2]
      ;[z2, z3] = [z3, z2]
    }
    swap = kt
    const a = mod(x2 + z2)
    const aa = mod(a * a)
    const b = mod(x2 - z2)
    const bb = mod(b * b)
    const e = mod(aa - bb)
    const c = mod(x3 + z3)
    const d = mod(x3 - z3)
    const da = mod(d * a)
    const cb = mod(c * b)
    x3 = mod((da + cb) * (da + cb))
    z3 = mod(x1 * mod((da - cb) * (da - cb)))
    x2 = mod(aa * bb)
    z2 = mod(e * mod(aa + A24 * e))
  }
  if (swap === 1n) {
    ;[x2, x3] = [x3, x2]
    ;[z2, z3] = [z3, z2]
  }
  return encode(mod(x2 * invert(z2)))
}

/** The public half of a 32-byte WireGuard private key. */
export function x25519PublicKey(privateKey: Uint8Array) {
  return ladder(privateKey, BASE)
}

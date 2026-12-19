// Every string on this terminal lives here. Edit this file first; the pages
// only lay it out.

import type { Host, Tunnel } from './lib/types'

export type ArtKey = 'cloud' | 'together' | 'apps' | 'key' | 'display'
export type Phosphor = 'orange' | 'amber' | 'green'

export const brand = {
  name: 'PHOSPHOR',
  status: 'FLEET MONITOR',
  tagline: 'EVERY MACHINE ON ONE TUBE.',
  version: 'v1.1.0',
}

export const banner = {
  title: 'PHOSPHOR / FLEET MONITOR',
  right: 'HTTPS CHECKS / 20S SWEEP',
}

/**
 * Machines on the tube before you add your own. These are placeholders:
 * replace the names and URLs with your real hosts, or remove them from the
 * dashboard and add yours. `access` is what the SSH/SFTP portal dials.
 */
export const seedHosts: Host[] = [
  { id: 'ws-01', name: 'WORKSTATION', url: 'https://example.com', paused: false, access: { user: '', host: 'example.com', port: 22, path: '' } },
  { id: 'ws-02', name: 'BUILD BOX', url: 'https://example.org', paused: false, access: { user: '', host: 'example.org', port: 22, path: '' } },
  { id: 'ws-03', name: 'HOME NAS', url: 'https://example.net', paused: false, access: { user: '', host: 'example.net', port: 22, path: '' } },
]

/** A placeholder tunnel so the console has something to show. */
export const seedTunnels: Tunnel[] = [
  {
    id: 'wg-01',
    name: 'HOME VPN',
    interface: 'wg0',
    address: '10.7.0.2/32',
    endpoint: 'vpn.example.com:51820',
    serverKey: '',
    clientKey: '',
    presharedKey: '',
    allowedIps: '0.0.0.0/0, ::/0',
    dns: '1.1.1.1',
    mtu: '1420',
    keepalive: '25',
    enabled: true,
  },
]

export const login = {
  headline: 'RESTRICTED TERMINAL. OPERATOR PASSWORD REQUIRED.',
  sub: 'ONE TUBE. EVERY MACHINE. NO GUESTS.',
  kicker: 'AUTH / OPERATOR SIGN-IN',
  label: 'PASSWORD',
  help: 'THE PASSWORD IS MONITOR_PASSWORD IN .DEV.VARS.',
  defaultPassword: 'DEFAULT PASSWORD IN USE. SET MONITOR_PASSWORD BEFORE YOU DEPLOY.',
  empty: 'ENTER THE PASSWORD.',
  note: 'ENTER TO CONNECT.',
}

export const fleet = {
  kicker: 'FLEET / LIVE ENDPOINTS',
  empty: 'NO MACHINES ON THIS TUBE',
  emptyHint: 'ADD THE FIRST ENDPOINT AND IT WILL BE CHECKED EVERY 20 SECONDS.',
  add: 'ADD MACHINE',
  addTitle: 'ADD MACHINE / ENDPOINT',
  nameLabel: 'MACHINE NAME',
  urlLabel: 'HTTPS ENDPOINT',
  urlHelp: 'THE URL THAT MUST ANSWER. HTTPS RECOMMENDED.',
  nameError: 'GIVE THE MACHINE A NAME.',
  urlError: 'THAT IS NOT AN HTTP OR HTTPS URL.',
  save: 'SAVE',
  removeTitle: 'REMOVE MACHINE',
  removeText: 'THIS STOPS CHECKING THE ENDPOINT AND DROPS ITS HISTORY.',
  remove: 'REMOVE',
  pause: 'PAUSE',
  resume: 'RESUME',
  checkNow: 'CHECK NOW',
  cancel: 'CANCEL',
  accessTitle: 'REMOTE ACCESS / OPTIONAL',
  accessHelp: 'USED FOR THE SSH AND SFTP LINKS. BLANK FIELDS FALL BACK TO THE ENDPOINT HOST.',
  sshUser: 'SSH USER',
  sshHost: 'SSH HOST',
  sshPort: 'SSH PORT',
  sftpPath: 'SFTP START PATH',
  access: 'REMOTE ACCESS / SSH + SFTP',
  copySsh: 'COPY SSH',
  copySftp: 'COPY SFTP',
  metrics: 'METRICS / LAST 60 CHECKS',
  noAccess: 'NO SSH DETAILS YET. ADD THEM FROM THE MACHINE FORM.',
}

export const portal = {
  title: 'REMOTE ACCESS PORTAL',
  kicker: 'PORTAL / SSH + SFTP',
  note: 'THESE LINKS HAND OFF TO THIS COMPUTER’S SSH CLIENT. THE TUBE CANNOT OPEN A SHELL ITSELF.',
  empty: 'NO MACHINES TO DIAL',
  emptyHint: 'ADD A MACHINE ON THE FLEET SCREEN AND ITS SSH AND SFTP LINKS APPEAR HERE.',
  ssh: 'SSH',
  sftp: 'SFTP',
  command: 'COMMAND',
  location: 'LOCATION',
  machine: 'MACHINE',
  back: 'BACK TO FLEET',
}

export const activity = {
  title: 'ACTIVITY LOG',
  kicker: 'LOG / MONITOR EVENTS',
  note: 'SIGN-INS, FLEET EDITS, OUTAGES AND GEO LOOKUPS. NEWEST FIRST.',
  empty: 'NOTHING LOGGED YET',
  emptyHint: 'SIGN-INS, STATUS CHANGES AND MACHINE EDITS LAND HERE AS THEY HAPPEN.',
  all: 'ALL',
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
  auth: 'AUTH',
}

export const vpn = {
  kicker: 'VPN / WIREGUARD TUNNELS',
  title: 'WIREGUARD CONSOLE',
  note: 'BUILD CLIENT CONFIGS AND THE SERVER STANZA. THE TUBE CANNOT CARRY UDP.',
  empty: 'NO TUNNELS WIRED',
  emptyHint: 'ADD A TUNNEL WITH ITS SERVER KEY AND ENDPOINT, THEN GENERATE A KEYPAIR.',
  add: 'ADD TUNNEL',
  addTitle: 'ADD TUNNEL / WIREGUARD',
  edit: 'EDIT TUNNEL',
  editTitle: 'EDIT TUNNEL / WIREGUARD',
  nameLabel: 'TUNNEL NAME',
  interfaceLabel: 'INTERFACE NAME',
  addressLabel: 'INTERFACE ADDRESS',
  endpointLabel: 'ENDPOINT (HOST:PORT)',
  endpointHelp: 'THE VPN SERVER’S PUBLIC ADDRESS, E.G. VPN.EXAMPLE.COM:51820.',
  serverKeyLabel: 'SERVER PUBLIC KEY',
  allowedLabel: 'ALLOWED IPS',
  dnsLabel: 'DNS',
  mtuLabel: 'MTU',
  keepaliveLabel: 'PERSISTENT KEEPALIVE',
  privateKeyLabel: 'CLIENT PRIVATE KEY (OPTIONAL)',
  privateKeyHelp: 'KEPT IN MEMORY FOR THIS VISIT ONLY. LEAVE BLANK TO GENERATE ONE.',
  privateKeyKeep: 'LEAVE BLANK TO KEEP THE CURRENT CLIENT KEY. A NEW KEY REPLACES IT.',
  nameError: 'GIVE THE TUNNEL A NAME.',
  endpointError: 'THAT IS NOT A HOST:PORT ENDPOINT.',
  keyError: 'THAT IS NOT A VALID WIREGUARD PRIVATE KEY.',
  save: 'SAVE',
  cancel: 'CANCEL',
  config: 'CLIENT CONFIG / WG-QUICK READY',
  qr: 'PHONE IMPORT',
  qrCaption: 'SCAN IN THE WIREGUARD APP',
  qrHelp: 'DRAWN IN THIS BROWSER FROM THE CONFIG ABOVE. NOTHING IS SENT TO A QR SERVICE.',
  qrNoKey: 'NO QR YET: A CONFIG WITHOUT ITS PRIVATE KEY WILL NOT IMPORT. GENERATE A KEYPAIR OR PASTE THE KEY WHEN EDITING.',
  server: 'SERVER PEER STANZA / PASTE ON THE VPN HOST',
  generate: 'GENERATE KEYPAIR',
  download: 'DOWNLOAD .CONF',
  copyConfig: 'COPY CONFIG',
  copyServer: 'COPY STANZA',
  pause: 'DISABLE',
  resume: 'ENABLE',
  remove: 'REMOVE',
  removeTitle: 'REMOVE TUNNEL',
  removeText: 'THIS DROPS THE TUNNEL AND ITS PUBLIC KEYS FROM THIS BROWSER.',
  privateNote: 'PRIVATE KEY HELD IN MEMORY FOR THIS VISIT ONLY. DOWNLOAD THE CONFIG BEFORE YOU RELOAD.',
  noPrivate: 'NO PRIVATE KEY IN THIS SESSION. GENERATE A KEYPAIR OR PASTE ONE WHEN ADDING THE TUNNEL.',
  endpointInfo: 'ENDPOINT IP / LOCATION',
  unresolved: 'NOT RESOLVED',
  keys: 'KEYS',
  serverKey: 'SERVER KEY',
  clientKey: 'CLIENT KEY',
  preshared: 'PRESHARED KEY',
  handoff: 'WG-QUICK UP NEEDS A REAL INTERFACE; THIS CONSOLE PREPARES THE FILES FOR IT.',
  statusNote: 'CONFIGURED MEANS THE CONFIG IS COMPLETE: ENDPOINT, SERVER KEY AND CLIENT KEY ARE ALL SET. IT DOES NOT MEAN THE TUNNEL IS UP.',
  tagNote: 'CONFIG COMPLETE / NOT CONNECTED',
  tagNoteIncomplete: 'ENDPOINT OR KEYS MISSING',
  tagNoteOff: 'DISABLED IN THIS BROWSER',
}

export type Shortcut = { keys: string[]; label: string; scope: 'ANYWHERE' | 'FLEET' }

export const shortcuts: Shortcut[] = [
  { keys: ['↑', '↓'], label: 'SELECT A MACHINE', scope: 'FLEET' },
  { keys: ['R'], label: 'CHECK EVERY MACHINE NOW', scope: 'FLEET' },
  { keys: ['A'], label: 'ADD A MACHINE', scope: 'FLEET' },
  { keys: ['P'], label: 'PAUSE / RESUME THE SELECTED MACHINE', scope: 'FLEET' },
  { keys: ['X'], label: 'REMOVE THE SELECTED MACHINE', scope: 'FLEET' },
  { keys: ['G'], label: 'OPEN THE ACCESS PORTAL', scope: 'ANYWHERE' },
  { keys: ['V'], label: 'OPEN THE WIREGUARD CONSOLE', scope: 'ANYWHERE' },
  { keys: ['L'], label: 'OPEN THE ACTIVITY LOG', scope: 'ANYWHERE' },
  { keys: ['C'], label: 'CYCLE COLOR', scope: 'ANYWHERE' },
  { keys: ['F'], label: 'SCANLINES + FLICKER ON/OFF', scope: 'ANYWHERE' },
  { keys: ['K'], label: 'SECRET SIGNAL', scope: 'ANYWHERE' },
  { keys: ['?'], label: 'THIS LIST', scope: 'ANYWHERE' },
  { keys: ['ESC'], label: 'CLOSE AN OVERLAY', scope: 'ANYWHERE' },
]

export const signal = {
  title: 'INCOMING SIGNAL',
  morse: '.- .-.. .-.. / -.-. .-.. . .- .-.',
  plain: 'ALL CLEAR.',
  note: 'THE TUBE STAYS LIT AS LONG AS THE ENDPOINTS ANSWER.',
}

export const notFound = {
  code: 'ERR 404',
  title: 'NO SIGNAL',
  text: 'THAT ROUTE IS NOT WIRED TO THIS TERMINAL.',
}

export const phosphors: { id: Phosphor; label: string }[] = [
  { id: 'orange', label: 'ORANGE' },
  { id: 'amber', label: 'AMBER' },
  { id: 'green', label: 'GREEN' },
]

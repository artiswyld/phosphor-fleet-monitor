# Phosphor / fleet monitor

An HTTPS uptime console for all your machines, drawn as one orange CRT. Sign
in, and every machine you list is checked from the Worker: status, response
time, p95, jitter, TTFB, payload size, uptime and the last 60 checks, refreshed
every 20 seconds. Each machine also gets an SSH/SFTP way in, a resolved
location, and the monitor keeps an activity log of everything it sees.

## Run it

```sh
npm install
cp .dev.vars.example .dev.vars   # then set MONITOR_PASSWORD
npm run dev        # Vite + the Worker in workerd
npm run build      # dist/client (assets) + dist/retro_terminal/index.js (Worker)
```

The default password is `phosphor` until `MONITOR_PASSWORD` is set. It is read
from `.dev.vars` locally and from a Worker secret when deployed. `SESSION_SECRET`
signs the session cookie; set your own before you deploy.

## The three screens

- `/` — the fleet. Status, latency, uptime and a sparkline per machine, a
  summary panel (nominal / down / average latency / overall uptime / total
  checks / slowest machine), and a detail panel with the full metric set, the
  last 60 checks, the resolved location and the machine's SSH + SFTP links.
- `/portal` — the remote access portal: every machine's `ssh://` link, an
  `sftp://` link that opens at its start path, and the exact command line, with
  a copy button. Those links hand off to this computer's own SSH client; the
  Worker never opens a shell.
- `/log` — the activity log: sign-ins and failed sign-ins, machines added,
  removed, paused or repointed, outages and recoveries, and location lookups.
  Filter by level; it refreshes every 5 seconds.
- `/vpn` — the WireGuard console: tunnels, a client `wg-quick` config you can
  copy or download as `.conf`, the matching server `[Peer]` stanza, keypair
  generation (X25519, the same format as `wg genkey`), and the endpoint's
  resolved IP, ISP and location.

Keys: `↑↓` select, `R` check now, `A` add, `P` pause/resume, `X` remove,
`D` download config (VPN), `G` access portal, `L` activity log, `V` WireGuard
console, `C` cycle phosphor, `F` scanlines off, `?` all shortcuts.

## WireGuard notes

The console builds the files, it does not carry the tunnel: a Worker cannot
open a UDP socket or a `wg0` interface. Generate or paste a client key, then
download the `.conf` and import it into the WireGuard app or `wg-quick`, and
paste the server stanza into the VPN host's own config.

Private keys are held in memory for the visit only — only public keys and
connection details are written to localStorage — so download the config before
you reload the page. Endpoint DNS and location come from the same resolver as
the fleet, cached for six hours.

## Machines and access details

The machine list is yours and lives in this browser's localStorage. It is
pushed to the Worker on load, so adding, pausing or removing a machine is
instant; the Worker owns the checks, the history, the locations and the log.

The add form takes the endpoint plus optional SSH user, SSH host, SSH port and
SFTP start path. Blank SSH fields fall back to the endpoint's hostname and port
22. The three seeded machines (`example.com`, `.org`, `.net`) are placeholders;
replace them from the dashboard, or edit `seedHosts` in `src/content.ts`.

## Edit it

- `src/content.ts` holds every string, the seeded machines and the copy.
- `src/worker/fleet.ts` is the probe: GET with an 8s timeout, 2xx–3xx counts as
  up, TTFB and payload size measured, last 60 checks kept per machine.
- `src/worker/geo.ts` resolves a hostname with Cloudflare DNS-over-HTTPS, then
  looks the address up (ipwho.is, falling back to ipapi.co) and caches it for
  six hours. Private (RFC1918) addresses are reported as a private network.
- `src/worker/log.ts` is the activity log ring buffer; `src/worker/auth.ts` is
  the password check, the HMAC session cookie and the login throttle.
- `src/pages/{Dashboard,Portal,Log,Login}.tsx` are the screens;
  `src/components/*` are the design-system parts. `src/styles.css` holds the
  phosphor tokens (orange, amber, green).

## Limits

Check history and the activity log live in the Worker's memory, so restarting
the Worker (or deploying) starts them over; the machine list survives in the
browser. Locations come from a public geo API and are only as accurate as that
database; machines on a private network have no public location. A Worker
cannot read a certificate's expiry date, so the dashboard reports whether the
TLS handshake succeeded rather than the days left. For history and certificate
dates that outlive a restart, move `fleet.ts` onto D1 plus a scheduled job.

## Deploy with Freebuff Sites

`deploy.json` already points at the build output. After `npm run build`, deploy
it with the `sites_deploy` tool, then set `MONITOR_PASSWORD` and
`SESSION_SECRET` in Sites → Secrets.

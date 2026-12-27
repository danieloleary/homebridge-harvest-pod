# Security policy

## Supported releases

Security maintenance targets the latest stable release listed in the
[GitHub releases](https://github.com/danieloleary/homebridge-harvest-pod/releases)
and published to npm. Use a supported Homebridge and Node.js version as listed
in the [installation guide](README.md#install). If you use an older release,
include its version in the report and reproduce on the current stable release
when you can do so safely.

## Report a vulnerability privately

Use GitHub's **Report a vulnerability** form to contact the maintainers
privately. If the form is unavailable, email the maintainer listed in the
`maintainers` field of the published npm package metadata.
[Private report form](https://github.com/danieloleary/homebridge-harvest-pod/security/advisories/new) ·
[Published maintainer contact](https://registry.npmjs.org/homebridge-harvest-pod/latest)

Include the plugin, Homebridge, and Node.js versions, the transport, a
description of the impact, and a minimal reproduction using synthetic data.
Keep vulnerability details out of public issues, discussions, and comments.
Never send your owner access key, Pod app or label password, pairing details, session
material, or household telemetry. If a credential was exposed, revoke or
rotate it through the appropriate owner or vendor controls and tell the
maintainer privately which kind of credential was involved.

Maintainers assess the report privately, reproduce it with synthetic data
and coordinate remediation and disclosure through a GitHub security advisory.
A fix, advisory publication and any upgrade of an installed bridge each
follow the applicable owner approval gate in [AGENTS.md](AGENTS.md).

## Trust boundaries

Local HTTP access starts disabled. With **Enable Harv and local agents** on and a
valid owner key, the child bridge binds to localhost (`127.0.0.1:8932`)
by default. Use the numeric URL. The listener accepts only IPv4 loopback
or an explicitly chosen private IPv4 address (10/8, 172.16/12 or
192.168/16) and ports 1024–65535. A private LAN bind exposes the listener
to other devices. HTTP carries keys and readings in clear text. Keep it
on a trusted network and never forward the port or publish a tunnel.

| Credential | Access on this listener |
| --- | --- |
| None | Static dashboard and PWA files, token styles and `GET /presentation` (design metadata). |
| Owner bearer token | `POST /mcp` including initialization, tool listing and calls. Also GET for `/state`, `/state.json`, `/sentence`, `/tank.json` and `/audit.json`. |
| Scoped household bearer token | Only `GET /tank.json` and `GET /pwa/glance.json`. No MCP, dashboard state, audit or key administration. The glance requires a household key even for the owner. |

Use the Authorization header. Host must match the numeric address and
port, and a supplied browser origin must match the HTTP origin. These
checks supplement the token gate. Homebridge settings manage keys
separately. Protect Homebridge admin access, config and backups. Issue
one household key per client. Revocation blocks the next connected read,
but an offline glance may retain a stale copy. Rotate an exposed owner key
and restart the child bridge. HomeKit pairing is independent.
[Rotation, rate limits and audit](docs/CONNECT-YOUR-AGENT.md#local-access-and-key-rotation)

### Read-only to the Pod

Direct to Pod uses local GET requests for telemetry. With an app password, Harv sends a form POST to `/login` to obtain a read session. On HTTP, credentials and session data travel in clear text. Use a trusted local network. Segmented network reads a local SQLite snapshot. Neither route sends control commands to the Pod. HomeKit controls reflect measured state and writes snap back to that state.

# Security policy

## Report a vulnerability privately

Email the maintainer listed in the [current npm package metadata](https://registry.npmjs.org/homebridge-harvest-pod/latest).
Use the email in `maintainers`. If GitHub offers **Report a vulnerability**
on the repository’s **Security** tab,
you can also use that private form.

Include the plugin, Homebridge and Node.js versions, the reading source,
the effect you saw and steps using invented data. Keep details out of
public issues and discussions. Leave out passwords, keys, cookies, pairing
codes, real addresses, readings and unedited logs. If you exposed a secret,
rotate it and tell the maintainer which kind of secret it was.

Maintainers review reports privately and coordinate fixes and disclosure
through a GitHub security advisory. [Release and installation approvals](AGENTS.md)
apply separately.

## Supported versions

Security maintenance covers the latest stable version published on both
[GitHub](https://github.com/danieloleary/homebridge-harvest-pod/releases)
and [npm](https://www.npmjs.com/package/homebridge-harvest-pod).
As of December 27, 2026, that version is **2.3.5**. Report issues in older
versions too. Include the version where you saw the problem. Check the
[install requirements](README.md#install) before updating.

## What Harv can do

Harv reads the Pod and reports measurements. It has no appliance controls.
HomeKit switches reflect equipment status. A write returns to the measured
state. All 23 Model Context Protocol (MCP) tools read cached data, local
history or an optional export. A schedule question can queue a settings read
for the next permitted poll. [Tool reference](docs/MCP-TOOLS.md)

**Direct to Pod** uses local GET requests. If you supply an app password,
Harv sends the username and password in a form POST to `/login` and keeps
the session cookie in memory. A challenged read can trigger one silent
login and one retry. A nonempty `HARVEST_POD_APP_PASSWORD` overrides the
saved password for Direct to Pod.

**From a logger file** reads a local SQLite copy. Your separate logger
handles its own login. If it reads a password from Homebridge, save it in
the masked field. The optional tank-top check uses the configured Pod
address without a password. [Upgrade and database guide](docs/UPGRADE.md)

## What leaves the house

Harv runs locally. Normal startup has no remote relay or cloud upload.
The remote pilot is a synthetic test with household enrollment closed.
Apple Home, a Shortcut, a Home Assistant installation or an agent can keep
copies and share data according to its own settings. An agent may send
answers to its provider when you connect it. A history of draws can reveal
routines. Use invented data in public demos and support requests.

The Pod connection defaults to HTTP. Anyone who can see that traffic can
read or alter readings, passwords and cookies. The optional HTTP listener
also sends keys and responses in clear text. Use a trusted network, limit
access to the devices you trust and keep the port off the public internet.
[Privacy and removal steps](docs/PRIVACY.md)

## Trust boundaries

**Allow local access** starts off. Enabling it requires an owner key of
32–256 letters, digits or `_ . ~ -`. Use **Generate owner key**. The
default is `127.0.0.1:8932`. A private IPv4 address in 10/8, 172.16/12 or
192.168/16 lets other devices reach the listener. Ports run from 1024 to
65535. Use the numeric address. The listener checks the Host and any
supplied Origin against that address and port.

| Access | What it opens |
| --- | --- |
| Anyone who can reach the listener | Static sign-in pages and assets, styles and `GET /presentation` design metadata. |
| Owner bearer key | `POST /mcp`, plus GET for `/state`, `/state.json`, `/sentence`, `/tank.json` and `/audit.json`. |
| Household bearer key | Only `GET /tank.json` and `GET /pwa/glance.json`. Glance requires this key even for the owner. |

Use the Authorization header. Missing or wrong keys normally get HTTP 401.
Repeated attempts can get 429. Homebridge settings manage keys separately.
Rotate an exposed owner key, save and restart the child bridge. Revoke a
household key to block the next connected read. [Limits and rotation](docs/CONNECT-YOUR-AGENT.md#local-access-and-key-rotation)

## What stays on disk

- **Homebridge** saves the owner key and any entered Pod app password in
  plaintext in `config.json`. Masking hides the field on screen. Protect
  settings, backups, pairing files and service environments. Use owner-only
  permissions for secret files. Leave the password field blank if the
  environment supplies it.
- **Direct to Pod** keeps a normalized sample and timing information in
  `homebridge-harvest-pod/spacing.db`. Each address has a separate
  `native-*.db` history. It retains up to 8,928 readings within 31 days of
  the newest observation. Old data can remain when polling stops.
- **Logger mode** copies the database and available write-ahead log or
  journal into private `snapshot-*` folders under `homebridge-harvest-pod/`.
  The source belongs to the logger. A copy includes the source's contents,
  so keep credentials out of that database. Optional paired exports stay
  at their configured path.
- **Household keys** live as fingerprints, labels, IDs and creation times
  in `harvest-pod/access.sqlite`. Glance can store the actual household
  key and a past tank reading in browser storage. Sign out or clear site
  data on each device. The full dashboard holds its owner key in memory.
- **Logs** can contain fault codes, timing and firmware changes. The
  listener keeps up to 128 query events in memory. Homebridge manages its
  own log retention. Share a short, sanitized description of the fault.

See the [fault reference](docs/FAULTS.md) for recovery steps.

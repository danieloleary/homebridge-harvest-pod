# Security policy

## Report a vulnerability privately

Use GitHub's **Report a vulnerability** form to contact the maintainers
privately. If the form is unavailable, email the maintainer listed in the
`maintainers` field of the published npm package metadata.
[Private report form](https://github.com/danieloleary/homebridge-harvest-pod/security/advisories/new) ·
[Published maintainer contact](https://registry.npmjs.org/homebridge-harvest-pod/latest)

Include the plugin, Homebridge, and Node.js versions, the transport, a
description of the impact, and a minimal reproduction using synthetic data.
Keep vulnerability details out of public issues, discussions, and comments.
Never send your owner access key, Pod label password, pairing details, session
material, or household telemetry. If a credential was exposed, revoke or
rotate it through the appropriate owner or vendor controls and tell the
maintainer privately which kind of credential was involved.

## Trust boundaries

- **Owner-local.** The plugin runs in the owner's Homebridge child bridge.
  Keep the Pod and optional HTTP listener on a trusted local network. The
  listener defaults to loopback. Paired HomeKit clients receive telemetry
  through Homebridge.
- **Token-gated.** The optional local listener requires the owner access key
  as a bearer token for MCP, dashboard telemetry, and Siri data. Static
  dashboard assets and presentation metadata are available before unlock.
  Treat anyone with the key as able to read the exposed data. Keep the HTTP
  listener off the public internet.
- **Read-only to the Pod.** Native Pod uses local GET requests to read
  telemetry. Segmented network reads a local SQLite logger snapshot in
  read-only mode. HomeKit controls reflect measured state and writes snap
  back to that state. Neither transport can send control commands to the Pod.

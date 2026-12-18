// Generated device material exists only in the disposable synthetic harness.
import { execFileSync } from 'node:child_process'
import { generateKeyPairSync, X509Certificate } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { remoteRelay } from '../../packages/mcp/remote-relay.mjs'
import { remoteConnector } from '../../packages/homebridge/remote-connector.mjs'
import { nonce } from '../../packages/mcp/remote-contract.mjs'
import { scratch } from '../support.mjs'

export function pilotCertificates(t) {
  const directory = scratch(t)
  const config = join(directory, 'certificate.cnf')
  writeFileSync(config, '[req]\ndistinguished_name=dn\nx509_extensions=extensions\n[dn]\n[extensions]\nsubjectAltName=IP:127.0.0.1\n', { mode: 0o600 })
  function certificate(name) {
    const key = join(directory, name + '.key')
    const cert = join(directory, name + '.crt')
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=synthetic-' + name,
      '-config', config, '-keyout', key, '-out', cert], { stdio: 'ignore' })
    return { key: readFileSync(key), cert: readFileSync(cert) }
  }
  const server = certificate('relay')
  const device = certificate('device')
  const other = certificate('other')
  return { server: { ...server, ca: [device.cert, other.cert] }, device: { ...device, ca: server.cert },
    other: { ...other, ca: server.cert }, fingerprint: new X509Certificate(device.cert).fingerprint256 }
}

export async function lab(t, now, approve, state = {}) {
  const certificates = pilotCertificates(t)
  const keys = generateKeyPairSync('ed25519')
  const bridge = nonce()
  let connector
  const relay = await remoteRelay({ bridge, fingerprint: certificates.fingerprint, tls: certificates.server,
    signingKey: keys.privateKey, now, owner: {
      approve: grant => approve(grant.scope, grant),
      activate: grant => connector.approve(grant),
      deny: id => connector.deny(id),
    } })
  const options = { origin: relay.deviceOrigin, bridge, tls: certificates.device, relayKey: keys.publicKey, now }
  connector = remoteConnector(state, options)
  t.after(() => { connector.stop(); relay.close() })
  return {
    relay, options, certificates, keys,
    get resource() { return relay.resource },
    get ready() { return relay.ready },
    get connector() { return connector },
    useConnector(value) { connector.stop(); connector = value },
    revoke: relay.revoke,
    serveOne: () => connector.serveOne(),
  }
}

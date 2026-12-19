// Synthetic-only authorization scaffold. The trusted fixture harness holds
// owner capabilities. A client receives only list/call and an issued token.
import { askTools, checkInput, toolDefinitions } from './tools.mjs'
import { digest, nonce, pilotClock, scopes, tokenLifetime } from './remote-contract.mjs'

const syntheticId = /^synthetic-[a-z0-9-]{1,48}$/
const opaqueToken = /^[A-Za-z0-9_-]{43}$/

export function syntheticHouseholdAccess(bindings, { now = Date.now, onEvent = () => {} } = {}) {
  const clock = pilotClock(now)
  const grants = new Map()
  const owners = new Map()
  const bridges = new Set()
  const states = new Set()

  function audit(operation, outcome) {
    // No household, grant, token, caller arguments or answer in the trace.
    onEvent(outcome === 'denied' ? 'warn' : 'info', 'second_house_auth', { operation, outcome })
  }

  function deny(operation) {
    audit(operation, 'denied')
    throw new Error('household_access_denied')
  }

  function authorize(operation, householdId, token) {
    const grant = typeof token === 'string' && opaqueToken.test(token) && grants.get(digest(token))
    let time
    try {
      time = clock()
    } catch {
      return deny(operation)
    }
    // A selector can only confirm the token's binding. It cannot pick a reader.
    if (!grant || grant.householdId !== householdId || time >= grant.expiresAt) return deny(operation)
    return grant
  }

  for (const { synthetic, householdId, bridgeId, state } of bindings) {
    if (synthetic !== true || typeof householdId !== 'string' || !syntheticId.test(householdId) ||
        typeof bridgeId !== 'string' || !syntheticId.test(bridgeId) || !state || typeof state.read !== 'function' ||
        owners.has(householdId) || bridges.has(bridgeId) || states.has(state)) {
      throw new Error('invalid_synthetic_household_binding')
    }
    bridges.add(bridgeId)
    states.add(state)
    // Each owner capability closes over one registered reader and its own grants.
    // Keep this in the trusted test harness, outside the client's read surface.
    const ask = askTools(state, { now })
    const issued = new Map()
    owners.set(householdId, Object.freeze({
      grant(scope) {
        if (typeof scope !== 'string' || !Object.hasOwn(scopes, scope)) return deny('grant')
        const tool = toolDefinitions.find(({ name }) => name === scopes[scope])
        const expiresAt = clock() + tokenLifetime
        const id = nonce()
        const token = nonce()
        const fingerprint = digest(token)
        grants.set(fingerprint, { householdId, tool, ask, expiresAt })
        issued.set(id, fingerprint)
        audit('grant', 'allowed')
        return { id, token, expiresAt }
      },
      revoke(id) {
        const fingerprint = issued.get(id)
        if (!fingerprint) {
          audit('revoke', 'denied')
          return false
        }
        grants.delete(fingerprint)
        issued.delete(id)
        audit('revoke', 'allowed')
        return true
      },
    }))
  }

  const client = Object.freeze({
    list(householdId, token) {
      const grant = authorize('list', householdId, token)
      audit('list', 'allowed')
      return { synthetic: true, householdId, tools: [structuredClone(grant.tool)] }
    },
    async call(householdId, token, name, args = {}) {
      const grant = authorize('call', householdId, token)
      if (name !== grant.tool.name) return deny('call')
      try {
        checkInput(grant.tool, args)
      } catch {
        return deny('call')
      }
      let answer
      try {
        answer = await grant.ask(name, args)
      } catch {
        throw new Error('household_read_failed')
      } finally {
        // History can be asynchronous. A revoked or expired grant must not
        // release an answer, even when the read began with valid authorization.
        authorize('call', householdId, token)
      }
      audit('call', 'allowed')
      return { synthetic: true, householdId, answer: structuredClone(answer) }
    },
  })
  return { client, owners }
}

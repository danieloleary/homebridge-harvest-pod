import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import QRCode from 'qrcode'

// The HomeKit bridge payload uses the setup ID and PIN that HAP persisted.
export function setupUri({ pincode, category, setupID }) {
  if (!/^\d{3}-\d{2}-\d{3}$/.test(pincode ?? '') || category !== 2 || !/^[A-Z0-9]{4}$/.test(setupID ?? '')) {
    return null
  }
  const pin = BigInt(pincode.replaceAll('-', ''))
  const bridge = (BigInt(category) << 31n) | (1n << 28n) | pin
  return `X-HM://${bridge.toString(36).toUpperCase().padStart(9, '0')}${setupID}`
}

export async function pairingView(storagePath, configPath) {
  try {
    const config = JSON.parse(await readFile(configPath, 'utf8'))
    const platform = config.platforms?.find(({ platform }) => platform === 'HarvestPod' || platform === 'homebridge-harvest-pod.HarvestPod')
    const username = platform?._bridge?.username
    if (!/^(?:[\dA-F]{2}:){5}[\dA-F]{2}$/i.test(username ?? '')) return { status: 'setup' }
    const filename = `AccessoryInfo.${username.replaceAll(':', '').toUpperCase()}.json`
    const accessory = JSON.parse(await readFile(join(storagePath, 'persist', filename), 'utf8'))
    // Paired clients take precedence over a missing or outdated setup payload.
    if (Object.keys(accessory.pairedClients ?? {}).length) return { status: 'paired' }
    const uri = setupUri(accessory)
    if (!uri) return { status: 'pending' }
    return { status: 'ready', image: await QRCode.toDataURL(uri, { width: 168, margin: 2 }), fallback: accessory.pincode }
  } catch {
    return { status: 'pending' }
  }
}

import {
  adoptErisDevice,
  type DeviceSettings,
  loadDevice,
  updateDevice,
} from "#lib/settings/index.ts"
import { machineName } from "./native"

const LOCK = "atrix-device"

let inflight: Promise<DeviceSettings> | undefined

const fill = async () => {
  await adoptErisDevice().catch(console.error)

  const device = await loadDevice()
  const deviceId = device.deviceId || crypto.randomUUID()
  const deviceName = device.deviceName || (await machineName().catch(() => ""))

  if (deviceId === device.deviceId && deviceName === device.deviceName) {
    return device
  }

  await updateDevice(current => ({ ...current, deviceId, deviceName }))

  return loadDevice()
}

// navigator.locks is shared by every window of the app; the store has no compare-and-swap
const claim = (): Promise<DeviceSettings> =>
  globalThis.navigator?.locks?.request(LOCK, fill) ?? fill()

export const ensureDevice = () => {
  inflight ??= claim().finally(() => {
    inflight = undefined
  })

  return inflight
}

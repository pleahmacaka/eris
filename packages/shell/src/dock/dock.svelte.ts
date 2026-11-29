import { untrack } from "svelte"
import {
  type AppEntry,
  appIcon,
  listApps,
  onAppsChanged,
  onPinsChanged,
  pinnedApps,
  setTaskbarPin,
} from "#lib/native/apps.js"
import {
  listWindows,
  onWindowsChanged,
  type WindowEntry,
} from "#lib/native/windows.js"
import { type DeviceSettings, updateDevice } from "#lib/settings/index.ts"
import { atrixApps, fallbackPin, matchPin, windowIdentity } from "./identity"

export type DockPin = "windows" | "device" | null

export type DockGroup = {
  key: string
  name: string
  path: string
  pinned: DockPin
  windows: WindowEntry[]
}

const WINDOWS_POLL = 30_000

const icons = new Map<string, Promise<string | null>>()

export const iconFor = (path: string) => {
  let pending = icons.get(path)

  if (!pending) {
    pending = appIcon(path).catch(() => null)
    icons.set(path, pending)
  }

  return pending
}

const baseName = (path: string) => path.slice(path.lastIndexOf("\\") + 1)

const displayName = (file: string) => {
  const dot = file.lastIndexOf(".")
  const stem = dot > 0 ? file.slice(0, dot) : file

  return stem.charAt(0).toUpperCase() + stem.slice(1)
}

export const resolvePins = (paths: string[], apps: AppEntry[]): AppEntry[] => {
  const byPath = new Map([...apps, ...atrixApps()].map(a => [a.path, a]))

  return paths.map(
    (path): AppEntry =>
      byPath.get(path) ?? fallbackPin(path, displayName(baseName(path))),
  )
}

const ATRIX_PREFIX = "atrix:"

const pinnable = (path: string) => !path.startsWith(ATRIX_PREFIX)

const PIN_SETTLE = 1_500

const stem = (path: string) => displayName(baseName(path)).toLowerCase()

const samePin = (entry: AppEntry, path: string) => {
  const wanted = path.toLowerCase()

  return (
    entry.path.toLowerCase() === wanted ||
    entry.executable?.toLowerCase() === wanted ||
    entry.name.toLowerCase() === stem(path)
  )
}

// Windows may answer a third-party pin with success yet leave the list unchanged
const pinnedInWindows = async (path: string) => {
  await new Promise(resolve => setTimeout(resolve, PIN_SETTLE))

  return (await pinnedApps().catch(() => [])).some(entry =>
    samePin(entry, path),
  )
}

const windowsPin = (path: string, pinned: boolean) =>
  pinnable(path)
    ? setTaskbarPin(path, pinned).then(
        () => !pinned || pinnedInWindows(path),
        () => false,
      )
    : Promise.resolve(false)

export const setDockPin = async (path: string, pinned: boolean) => {
  const synced = await windowsPin(path, pinned)
  const kept = pinned && !synced

  await updateDevice(device => ({
    ...device,
    pinnedApps: [
      ...device.pinnedApps.filter(p => p !== path),
      ...(kept ? [path] : []),
    ],
  }))
}

export const adoptLegacyPins = async (device: DeviceSettings) => {
  const moved = device.pinnedApps.filter(pinnable)
  const unpinned = device.hiddenApps.filter(pinnable)

  if (moved.length === 0 && unpinned.length === 0) {
    return
  }

  const done = new Set<string>()

  for (const path of moved) {
    if (await windowsPin(path, true)) {
      done.add(path)
    }
  }

  for (const path of unpinned) {
    if (await windowsPin(path, false)) {
      done.add(path)
    }
  }

  await updateDevice(current => ({
    ...current,
    pinnedApps: current.pinnedApps.filter(p => !done.has(p)),
    hiddenApps: current.hiddenApps.filter(p => !done.has(p)),
  }))
}

export const groupWindows = (
  pinned: AppEntry[],
  devicePinned: AppEntry[],
  windows: WindowEntry[],
): DockGroup[] => {
  const groups: DockGroup[] = []
  const seen = new Set<string>()
  const byExe = new Map<string, DockGroup>()
  const pinGroups: { app: AppEntry; group: DockGroup }[] = []
  const own = atrixApps()

  const pin = (app: AppEntry, source: DockPin) => {
    const path = app.path.toLowerCase()

    if (seen.has(path)) {
      return
    }

    const group: DockGroup = {
      key: app.path,
      name: app.name,
      path: app.path,
      pinned: source,
      windows: [],
    }
    seen.add(path)
    groups.push(group)
    pinGroups.push({ app, group })
  }

  for (const app of pinned) {
    pin(app, "windows")
  }

  for (const app of devicePinned) {
    pin(app, "device")
  }

  for (const entry of windows) {
    const app = own.find(candidate => matchPin(candidate, entry) > 0)
    const exe = app?.path ?? windowIdentity(entry)
    let score = 0
    let group: DockGroup | undefined
    for (const candidate of pinGroups) {
      if (app && candidate.app.path !== app.path) {
        continue
      }

      const match = matchPin(candidate.app, entry)
      if (match > score) {
        score = match
        group = candidate.group
      }
    }
    group ??= byExe.get(exe)

    if (!group) {
      group = {
        key: exe,
        name: app?.name ?? displayName(baseName(entry.process)),
        path: app?.path ?? entry.process,
        pinned: null,
        windows: [],
      }
      byExe.set(exe, group)
      groups.push(group)
    }

    group.windows.push(entry)
  }

  return groups
}

export const dockAwake = $state({ visible: true })

class DockState {
  pinned = $state.raw<AppEntry[]>([])

  apps = $state.raw<AppEntry[]>([])

  windows = $state.raw<WindowEntry[]>([])
}

export const dock = new DockState()

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

let refreshing: Promise<void> | undefined
let again = false

const readWindows = async () => {
  do {
    again = false

    const next = await listWindows().catch(() => [])

    if (!same(next, dock.windows)) {
      dock.windows = next
    }
  } while (again)
}

export const refreshDock = () => {
  if (!dockAwake.visible) {
    return Promise.resolve()
  }

  if (refreshing) {
    again = true

    return refreshing
  }

  refreshing = readWindows().finally(() => {
    refreshing = undefined
  })

  return refreshing
}

export const startDock = () => {
  const refresh = refreshDock

  const refreshPins = () =>
    pinnedApps()
      .then(list => {
        if (!same(list, dock.pinned)) {
          dock.pinned = list
        }
      })
      .catch(() => undefined)

  const refreshApps = () =>
    listApps()
      .then(list => {
        dock.apps = list
      })
      .catch(() => undefined)

  refreshPins()
  refreshApps()

  const timer = setInterval(refresh, WINDOWS_POLL)
  const stopWake = $effect.root(() => {
    $effect(() => {
      if (dockAwake.visible) {
        untrack(refresh)
      }
    })
  })
  const stops = [
    onWindowsChanged(() => void refresh()),
    onAppsChanged(() => void refreshApps()),
    onPinsChanged(() => void refreshPins()),
  ]

  return () => {
    clearInterval(timer)
    stopWake()

    for (const stop of stops) {
      stop.then(off => off()).catch(() => undefined)
    }
  }
}

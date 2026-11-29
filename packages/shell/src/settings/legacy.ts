import { invoke } from "@tauri-apps/api/core"
import { load } from "@tauri-apps/plugin-store"
import type { DeviceSettings } from "./model.ts"
import { updateDevice } from "./store.ts"

const FILE = "settings.json"
const MARK = "erisDevice"
const LISTS = ["pinnedApps", "hiddenApps", "dockOrder", "trayOrder"] as const

const RENAMED: Record<string, string> = {
  "eris-files.exe": "atrix:files",
  "eris-terminal.exe": "atrix:terminal",
}

type ErisData = { data: string; settings: string | null }

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === "string")

const successor = (path: string) => {
  const file = path.slice(
    Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")) + 1,
  )

  return RENAMED[file.toLowerCase()] ?? path
}

const legacyDevice = (settings: string | null): Record<string, unknown> => {
  if (!settings) {
    return {}
  }

  const parsed: unknown = JSON.parse(settings)
  const device =
    parsed && typeof parsed === "object" && "device" in parsed
      ? parsed.device
      : null

  return device && typeof device === "object"
    ? Object.fromEntries(Object.entries(device))
    : {}
}

const adopt = (current: DeviceSettings, legacy: Record<string, unknown>) => {
  const next = { ...current }

  for (const key of LISTS) {
    const items = legacy[key]

    if (isStrings(items) && current[key].length === 0) {
      next[key] = [...new Set(items.map(successor))]
    }
  }

  const hidden = legacy.trayHidden

  if (isStrings(hidden)) {
    next.trayHidden = [...new Set([...current.trayHidden, ...hidden])]
  }

  return next
}

export const adoptErisDevice = async () => {
  const store = await load(FILE)

  if (await store.get<boolean>(MARK)) {
    return
  }

  const eris = await invoke<ErisData | null>("eris_data")
  const legacy = legacyDevice(eris?.settings ?? null)

  if (Object.keys(legacy).length > 0) {
    await updateDevice(current => adopt(current, legacy))
  }

  await store.set(MARK, true)
  await store.save()
}

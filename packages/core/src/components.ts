import { invoke } from "@tauri-apps/api/core"
import { emitTo } from "@tauri-apps/api/event"

export type Components = {
  agent: boolean
  shell: boolean
  files: boolean
  terminal: boolean
}

export type SettingsTab =
  | "general"
  | "appearance"
  | "harness"
  | "datasource"
  | "gateway"
  | "channels"
  | "calendar"
  | "shortcuts"
  | "security"
  | "devices"

export type DesktopSection =
  | "components"
  | "appearance"
  | "devices"
  | "dock"
  | "topbar"
  | "panel"
  | "launcher"
  | "tray"
  | "clock"
  | "media"
  | "claude"

export const MAIN_SETTINGS = "main:settings"

export const openMainSettings = (tab: SettingsTab) =>
  emitTo("main", MAIN_SETTINGS, tab)

export const openDesktopSettings = (section?: DesktopSection) =>
  invoke<void>("desktop_settings_open", { section: section ?? null })

export const loadComponents = () => invoke<Components>("desktop_components_get")

export const launchedComponents = () =>
  invoke<Components>("desktop_components_launched")

export const agentLaunched = () =>
  launchedComponents()
    .then(c => c.agent)
    .catch(() => true)

export const saveComponents = (components: Components) =>
  invoke<void>("desktop_components_set", { components })

export const startShell = () => invoke<void>("desktop_shell_start")

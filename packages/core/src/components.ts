import { invoke } from "@tauri-apps/api/core"

export type Components = {
  shell: boolean
  files: boolean
  terminal: boolean
}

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
  | "files"
  | "terminal"

export const openDesktopSettings = (section?: DesktopSection) =>
  invoke<void>("desktop_settings_open", { section: section ?? null })

export const loadComponents = () => invoke<Components>("desktop_components_get")

export const launchedComponents = () =>
  invoke<Components>("desktop_components_launched")

export const saveComponents = (components: Components) =>
  invoke<void>("desktop_components_set", { components })

export const startShell = () => invoke<void>("desktop_shell_start")

import type { SettingsTab } from "@atrix/core/components.ts"
import { panes } from "./panes.svelte.ts"
import { shell } from "./shell.svelte.ts"

export type Page =
  | "chat"
  | "knowledge"
  | "data"
  | "calendar"
  | "agent"
  | "apps"
  | "files"

export type Current =
  | { kind: "chat"; id: string }
  | {
      kind: "session"
      host: string
      id: string
      agent?: { id: string; description: string }
    }
  | null

export type Target =
  | { kind: "model"; gateway: string; model: string }
  | { kind: "harness"; host: string; harness: string; cwd: string }
  | { kind: "agent"; id: string; cwd: string }

export const nav = $state<{
  page: Page
  harness: { host: string; id: string } | null
  doc: string | null
  agent: string | null
  table: { name: string; table: string } | null
  target: Target
  palette: boolean
  find: boolean
  settingsTab: SettingsTab
  settingsHome: boolean
  settingsOpen: boolean
}>({
  page: "chat",
  harness: null,
  doc: null,
  agent: null,
  table: null,
  target: { kind: "model", gateway: "", model: "" },
  palette: false,
  find: false,
  settingsTab: "general",
  settingsHome: true,
  settingsOpen: false,
})

export const goPage = (page: Page) => {
  nav.page = page
  shell.closeDrawer()
}

export const openSettings = (tab?: SettingsTab) => {
  if (tab) {
    nav.settingsTab = tab
  }

  nav.settingsHome = !tab
  nav.palette = false
  nav.settingsOpen = true
}

export const openConversation = (current: Current) => {
  panes.show(current)
  goPage("chat")
}

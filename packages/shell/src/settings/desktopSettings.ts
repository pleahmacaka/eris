import type { DesktopSection } from "@atrix/core/components.ts"
import { m } from "@atrix/i18n/messages.js"
import type { LauncherTrigger } from "#lib/settings/index.ts"

export type DesktopPage =
  | "general"
  | "appearance"
  | "devices"
  | "dock"
  | "topbar"
  | "panel"
  | "launcher"
  | "tray"

export const DESKTOP_PAGES: {
  id: DesktopPage
  label: string
  icon: string
}[] = [
  { id: "general", label: m.settings_general(), icon: "lucide:settings" },
  { id: "appearance", label: m.settings_appearance(), icon: "lucide:palette" },
  {
    id: "devices",
    label: m.shell_page_devices(),
    icon: "lucide:monitor-smartphone",
  },
  { id: "dock", label: m.desktop_dock(), icon: "lucide:panel-bottom" },
  { id: "topbar", label: m.desktop_topbar(), icon: "lucide:panel-top" },
  { id: "panel", label: m.desktop_panel(), icon: "lucide:calendar" },
  { id: "launcher", label: m.desktop_launcher(), icon: "lucide:search" },
  { id: "tray", label: m.desktop_tray(), icon: "lucide:layout-grid" },
]

export const DESKTOP_SECTIONS: {
  id: DesktopSection
  page: DesktopPage
  label: string
  icon: string
}[] = [
  {
    id: "components",
    page: "general",
    label: m.desktop_components(),
    icon: "lucide:blocks",
  },
  {
    id: "appearance",
    page: "appearance",
    label: m.settings_appearance(),
    icon: "lucide:palette",
  },
  {
    id: "devices",
    page: "devices",
    label: m.shell_page_devices(),
    icon: "lucide:monitor-smartphone",
  },
  {
    id: "dock",
    page: "dock",
    label: m.desktop_dock(),
    icon: "lucide:panel-bottom",
  },
  {
    id: "topbar",
    page: "topbar",
    label: m.desktop_topbar(),
    icon: "lucide:panel-top",
  },
  {
    id: "panel",
    page: "panel",
    label: m.desktop_panel(),
    icon: "lucide:calendar",
  },
  {
    id: "launcher",
    page: "launcher",
    label: m.desktop_launcher(),
    icon: "lucide:search",
  },
  {
    id: "tray",
    page: "tray",
    label: m.desktop_tray(),
    icon: "lucide:layout-grid",
  },
  { id: "clock", page: "tray", label: m.desktop_clock(), icon: "lucide:clock" },
  { id: "media", page: "tray", label: m.desktop_media(), icon: "lucide:music" },
  {
    id: "claude",
    page: "tray",
    label: m.desktop_claude(),
    icon: "lucide:gauge",
  },
]

export const TRIGGERS: { id: LauncherTrigger; label: string }[] = [
  { id: "win", label: m.desktop_trigger_win() },
  { id: "shortcut", label: m.desktop_trigger_shortcut() },
  { id: "both", label: m.desktop_trigger_both() },
]

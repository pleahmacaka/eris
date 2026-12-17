<script lang="ts">
import { startAppearance } from "@eris/core/store/appearance.svelte.ts"
import FilesSettings from "@eris/files/components/settings/FilesSettings.svelte"
import { FILES_PAGES, isFilesPage } from "@eris/files/components/settings/pages.ts"
import { m } from "@eris/i18n/messages.js"
import DesktopComponents from "@eris/shell/settings/DesktopComponents.svelte"
import DesktopDevices from "@eris/shell/settings/DesktopDevices.svelte"
import DesktopDock from "@eris/shell/settings/DesktopDock.svelte"
import DesktopLauncher from "@eris/shell/settings/DesktopLauncher.svelte"
import DesktopTray from "@eris/shell/settings/DesktopTray.svelte"
import { desktopSettings, windows } from "@eris/shell/settings/desktop.svelte.ts"
import { DESKTOP_PAGES, type DesktopPage } from "@eris/shell/settings/desktopSettings.ts"
import TerminalSettings from "@eris/terminal/app/TerminalSettings.svelte"
import ErrorAlert from "@eris/ui/ErrorAlert.svelte"
import AppearanceTab from "@eris/ui/settings/AppearanceTab.svelte"
import SettingsList from "@eris/ui/settings/SettingsList.svelte"
import WindowControls from "@eris/ui/WindowControls.svelte"
import { invoke } from "@tauri-apps/api/core"
import { emit, listen } from "@tauri-apps/api/event"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { tick } from "svelte"

const OPENED = "desktop-settings:open"

const SHARED: DesktopPage[] = ["general", "appearance", "devices"]

const DOCKED: DesktopPage[] = ["topbar", "tray"]

const appWindow = getCurrentWindow()

let body = $state<HTMLElement>()

const device = $derived(desktopSettings.device)

const launcher = $derived(desktopSettings.launcher)

const components = $derived(desktopSettings.components)

const shell = $derived(windows && components?.shell === true && device !== null && launcher !== null)

const desktopPages = $derived(
  DESKTOP_PAGES.filter(
    p => SHARED.includes(p.id) || (shell && (device?.features.dock || !DOCKED.includes(p.id))),
  ).map(p => ({ ...p, group: SHARED.includes(p.id) ? undefined : m.desktop_component_shell() })),
)

const filesPages = $derived(
  components?.files ? FILES_PAGES.map(p => ({ ...p, group: m.desktop_component_files() })) : [],
)

const terminalPages = $derived(
  components?.terminal
    ? [
        {
          id: "terminal" as const,
          label: m.settings_general(),
          icon: "lucide:square-terminal",
          group: m.desktop_component_terminal(),
        },
      ]
    : [],
)

const pages = $derived([...desktopPages, ...filesPages, ...terminalPages])

const current = $derived(pages.find(p => p.id === desktopSettings.page) ?? pages[0])

const take = () =>
  invoke<string | null>("desktop_settings_section")
    .then(desktopSettings.open)
    .catch(() => undefined)

$effect(() => {
  appWindow.setTitle(m.desktop_settings_title()).catch(() => undefined)
  desktopSettings.load()
  take()

  const stop = listen(OPENED, take)

  return () => {
    stop.then(unlisten => unlisten())
  }
})

$effect(() => desktopSettings.watch())

$effect(() => {
  emit("dock-peek", current.id === "dock" || current.id === "tray").catch(() => undefined)
})

$effect(() => {
  const stop = appWindow.onCloseRequested(() => emit("dock-peek", false).catch(() => undefined))

  return () => {
    stop.then(unlisten => unlisten())
  }
})

$effect(() => startAppearance())

$effect(() => {
  const id = desktopSettings.focus

  if (!id || current.id !== desktopSettings.page) {
    return
  }

  tick().then(() => {
    body?.querySelector(`[data-desktop-section="${id}"]`)?.scrollIntoView({ block: "start" })
    desktopSettings.focus = null
  })
})
</script>

<div class="window-frame flex h-dvh flex-col bg-base-200" data-frame>
  <header class="flex h-10 shrink-0 items-center gap-1 ps-2 pe-1.5 select-none" data-tauri-drag-region>
    <h1 class="pointer-events-none min-w-0 flex-1 truncate ps-1 text-sm font-medium">
      {m.desktop_settings_title()}
    </h1>
    <WindowControls />
  </header>
  <div class="flex min-h-0 flex-1 gap-2 px-2 pb-2">
    <aside class="my-1 flex w-48 shrink-0 flex-col overflow-y-auto rounded-box border border-base-300 bg-base-100 pt-2">
      <SettingsList items={pages} current={current.id} onpick={id => (desktopSettings.page = id)} />
    </aside>
    {#key current.id}
      <section
        bind:this={body}
        class="@container scroll-stable flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto p-1"
        aria-label={current.label}
      >
        <header class="flex flex-col gap-0.5 px-1 pt-2">
          {#if current.group}
            <p class="text-xs text-base-content/50">{current.group}</p>
          {/if}
          <h2 class="text-lg font-semibold">{current.label}</h2>
        </header>
        <ErrorAlert message={desktopSettings.saving.failure} />
        {#if current.id === "general"}
          <DesktopComponents />
        {:else if current.id === "appearance"}
          <AppearanceTab />
        {:else if current.id === "devices"}
          <DesktopDevices />
        {:else if isFilesPage(current.id)}
          <FilesSettings page={current.id} />
        {:else if current.id === "terminal"}
          <TerminalSettings />
        {:else if device && launcher}
          {#if current.id === "dock" || current.id === "topbar" || current.id === "panel"}
            <DesktopDock {device} page={current.id} />
          {:else if current.id === "launcher"}
            <DesktopLauncher {device} {launcher} />
          {:else}
            <DesktopTray {device} />
          {/if}
        {/if}
      </section>
    {/key}
  </div>
</div>

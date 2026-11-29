<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { ensureDevice } from "@atrix/shell/device.js"
  import {
    BarZones,
    DockLayout,
    dockAwake,
    TrayStatus,
    watchPopovers,
  } from "@atrix/shell/dock/index.js"
  import { rem } from "@atrix/shell/dock/rem.svelte.js"
  import { barMenu } from "@atrix/shell/dock/tray/menus.js"
  import { watchEdit } from "@atrix/shell/edit/index.js"
  import * as native from "@atrix/shell/native/index.js"
  import { type DeviceSettings, onDevice } from "@atrix/shell/settings/index.ts"
  import { contextMenu } from "@atrix/ui/contextMenu.svelte.ts"
  import { listen } from "@tauri-apps/api/event"
  import { getCurrentWindow } from "@tauri-apps/api/window"
  import { untrack } from "svelte"

  const layout = new DockLayout("topbar")

  const status = new TrayStatus(() => layout.device.showNotifications && dockAwake.visible)

  const on = $derived(layout.device.features.dock && layout.device.topBar)

  const sync = async (next: DeviceSettings) => {
    layout.device = next

    if (!next.features.dock || !next.topBar) {
      await native.releaseTopbar().catch(() => undefined)

      return
    }

    await layout.applyLayout()
    await native.showWindow("topbar").catch(() => undefined)
  }

  $effect(() => {
    const box = layout.menuBox

    native
      .extendTopbar(0, box ? [box.left, box.top, box.right, box.bottom] : null)
      .catch(() => undefined)
  })

  $effect(() => {
    ensureDevice().then(sync)

    const stops = [
      onDevice(d => {
        void sync(d)
      }),
      native.onDockFullscreen(fullscreen => {
        if (fullscreen) {
          layout.closeMenus()
        }
      }),
      listen("atrix-close-menus", () => {
        layout.closeLocal()
      }),
      getCurrentWindow().onFocusChanged(({ payload }) => layout.focusChanged(payload)),
    ]
    const stopPopovers = watchPopovers(layout.claim)
    const stopEditWatch = watchEdit()

    return () => {
      stopPopovers()
      stopEditWatch()

      for (const stop of stops) {
        stop.then(fn => fn())
      }
    }
  })

  $effect(() => {
    void layout.staticKey

    if (on) {
      untrack(layout.applyLayout)
    }
  })
</script>

{#if on}
  <nav
    class={[
      "dock-edge flex items-center gap-2 border-b border-base-300 px-2 select-none",
      layout.islands ? "bg-base-200" : "bg-base-100",
    ]}
    style:height={rem(layout.barHeight)}
    aria-label={m.dock_top_bar()}
    oncontextmenu={e => contextMenu.show(e, barMenu(layout.device.showSettingsButton))}
  >
    <BarZones {layout} {status} />
  </nav>
{/if}

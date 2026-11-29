<script lang="ts">
import { ATRIX_ITEMS, type AtrixItems } from "@atrix/host/launcher/atrix.js"
import { ensureDevice } from "@atrix/shell/device.js"
import {
  contextmenu,
  keydown,
  Launcher,
  LauncherFooter,
  loadFrecency,
  pointerdown,
  ResultList,
  SearchBox,
  subscribeTimers,
} from "@atrix/shell/launcher/index.js"
import { onAppsChanged, onPinsChanged } from "@atrix/shell/native/apps.js"
import { onWindowShown } from "@atrix/shell/native/windows.js"
import { loadProfile, onDevice, onProfile } from "@atrix/shell/settings/index.ts"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import { listen } from "@tauri-apps/api/event"
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow"

const launcher = new Launcher()

$effect(() => {
  ensureDevice()
    .then(d => {
      launcher.device = d
    })
    .catch(() => undefined)
  loadFrecency().then(() => {
    launcher.usage += 1
  })
  loadProfile().then(p => {
    launcher.profile = p
  })
  launcher.refresh()

  const stopTimers = subscribeTimers(items => {
    launcher.timers = items
  })

  const stops = [
    onProfile(p => {
      launcher.profile = p
    }),
    onDevice(d => {
      launcher.device = d
    }),
    onWindowShown("launcher", () => {
      launcher.setQuery("")
      launcher.usage += 1
      launcher.reopen()
      launcher.input?.focus()
    }),
    onAppsChanged(() => launcher.refreshApps()),
    onPinsChanged(() => launcher.refreshApps()),
    listen<string>("launcher-query", e => {
      launcher.setQuery(e.payload)
      launcher.input?.focus()
    }),
    getCurrentWebviewWindow().listen<AtrixItems>(ATRIX_ITEMS, e => {
      launcher.atrix = e.payload
    }),
  ]

  return () => {
    stopTimers()

    for (const stop of stops) {
      stop.then(fn => fn())
    }
  }
})

$effect(() => {
  launcher.input?.focus()
})

$effect(() => {
  if (launcher.clipMode) {
    launcher.refreshClips()
  }
})
</script>

<svelte:window
  onkeydown={e => keydown(launcher, e)}
  onpointerdowncapture={pointerdown}
  onfocus={() => launcher.input?.focus()}
/>

<main
  class="flex min-h-0 flex-1 select-none flex-col p-3"
  oncontextmenu={e => contextmenu(launcher, e)}
>
  <section
    data-launcher
    class="popover-box flex min-h-0 flex-1 flex-col gap-1 p-1.5"
  >
    <SearchBox {launcher} />
    <ResultList {launcher} />
    <ErrorAlert message={launcher.error} />
    {#if launcher.device.showKeymap}
      <LauncherFooter {launcher} />
    {/if}
  </section>
</main>

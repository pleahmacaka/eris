<script lang="ts">
import "../app.css"
import "virtual:iconify-embed"
import "@atrix/core/store/chatWidth.svelte.ts"
import LockScreen from "@atrix/ai/lock/LockScreen.svelte"
import LockSetup from "@atrix/ai/lock/LockSetup.svelte"
import { startExternalLinks } from "@atrix/core/links.ts"
import { startLogging } from "@atrix/core/logging.ts"
import { android, client, desktop } from "@atrix/core/platform.ts"
import { startAppearance } from "@atrix/core/store/appearance.svelte.ts"
import { followSettings } from "@atrix/core/store/follow.ts"
import { currentLocale } from "@atrix/core/store/locale.ts"
import { startCalendarSync } from "@atrix/host/calendar/android.svelte.ts"
import { startDesktopCalendar } from "@atrix/host/calendar/desktop.ts"
import { startChannels } from "@atrix/host/channels/relay.svelte.ts"
import Onboarding from "@atrix/host/devices/Onboarding.svelte"
import { lockKind, screen } from "@atrix/host/lock/lock.svelte.ts"
import { startLocalHost } from "@atrix/host/p2p/hosts.svelte.ts"
import { sync } from "@atrix/host/p2p/sync.svelte.ts"
import { connectOpenRouter } from "@atrix/host/store/gateways.svelte.ts"
import { local } from "@atrix/host/store/local.svelte.ts"
import { captureCallback, finishCallback } from "@atrix/host/store/openrouter.ts"
import { migrateVoiceURL } from "@atrix/host/store/speech.svelte.ts"
import { startTokscaleSubmit } from "@atrix/host/store/usageGraph.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { errorText } from "@atrix/ui/attempt.svelte.ts"
import IconButton from "@atrix/ui/IconButton.svelte"
import { startTitleTips } from "@atrix/ui/tooltip.ts"
import UpdatePrompt from "@atrix/ui/update/UpdatePrompt.svelte"
import Icon from "@iconify/svelte"
import { invoke } from "@tauri-apps/api/core"
import { onMount, type Snippet } from "svelte"

let { children }: { children: Snippet } = $props()

let failure = $state<string | null>(null)

let headless = $state(false)

const report = (e: unknown) => {
  failure = errorText(e)
}

const overlay = location.pathname.startsWith("/overlay")

const floating = location.pathname.startsWith("/float")

const shell = location.pathname.startsWith("/shell/")

// the Android build ships without the screen lock
const lockable = !android

document.documentElement.lang = currentLocale()

if (!overlay && !floating) {
  startLogging()
}

if (!overlay && !shell) {
  if (!floating) {
    startTokscaleSubmit()

    if (lockable) {
      screen.watch()
    }
  }

  startAppearance()
  startExternalLinks()
}

if (!overlay) {
  startTitleTips()
}

onMount(async () => {
  if (overlay || shell) {
    return
  }

  if (floating) {
    await local.load().catch(report)

    return
  }

  if (desktop) {
    invoke("tray_labels", { open: m.tray_open(), quit: m.shell_quit() }).catch(() => {})
  }

  headless = desktop && (await invoke<boolean>("headless").catch(() => false))

  captureCallback()

  const loading = local.load()

  const hosting = loading.catch(() => {}).then(startLocalHost)

  hosting.then(startChannels).catch(report)
  hosting
    .catch(() => {})
    .then(startDesktopCalendar)
    .catch(report)

  try {
    await loading
    await migrateVoiceURL()

    const key = await finishCallback()

    if (key) {
      await connectOpenRouter(key)
    }

    const code = desktop
      ? await invoke<string | null>("startup_pair_code").catch(() => null)
      : null

    await sync.start()
    startCalendarSync()

    if (code) {
      await sync.connect(code)
    }

    if (desktop) {
      const { listen } = await import("@tauri-apps/api/event")

      await listen<string>("pair-code", e => {
        sync.connect(e.payload).catch(report)
      })
    }
  } catch (e) {
    report(e)
  }
})
</script>

<svelte:window onstorage={shell ? undefined : followSettings} />

{#if shell}
  {@render children()}
{:else if headless}
  <main class="grid h-dvh place-items-center">{m.headless_running()}</main>
{:else if !overlay && !floating && client && sync.loaded && sync.peers.size === 0}
  <Onboarding />
{:else if overlay || local.ready}
  <div
    class="lock-blur contents"
    inert={lockable && screen.locked && !!lockKind()}
    data-locked={(lockable && screen.locked && !!lockKind()) || undefined}
  >
    {@render children()}
  </div>
  {#if !overlay && lockable}
    <LockScreen />
  {/if}
  {#if !overlay && !floating && lockable}
    <LockSetup />
  {/if}
{:else}
  <main class="grid h-dvh place-items-center">
    <span class="loading loading-spinner opacity-60"></span>
  </main>
{/if}

{#if failure}
  <div class="toast toast-end">
    <div role="alert" class="alert alert-error text-sm">
      <Icon icon="lucide:circle-alert" class="size-4 shrink-0" />
      <span class="min-w-0 break-words">{failure}</span>
      <IconButton
        icon="lucide:x"
        label={m.common_close()}
        size="xs"
        onclick={() => {
          failure = null
        }}
      />
    </div>
  </div>
{/if}

{#if !overlay && !floating && !shell}
  <UpdatePrompt />
{/if}


<script lang="ts">
import { logFailure } from "@atrix/core/logging.ts"
import {
  askNav,
  type NavFrame,
  navSignature,
  navState,
  RemoteHosts,
  sendNav,
} from "@atrix/host/p2p/float.svelte.ts"
import { nav } from "@atrix/host/store/nav.svelte.ts"
import { panes } from "@atrix/host/store/panes.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import ContextMenu from "@atrix/ui/ContextMenu.svelte"
import { handleContextMenu } from "@atrix/ui/contextMenu.svelte.ts"
import IconButton from "@atrix/ui/IconButton.svelte"
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow"
import { getCurrentWindow } from "@tauri-apps/api/window"
import Sidebar from "./Sidebar.svelte"

const remotes = new RemoteHosts()

const win = getCurrentWindow()

let pinned = $state(false)

let last = ""

let sent = 0

let origin = ""

const next = (frame: NavFrame): NavFrame => {
  sent += 1

  return { ...frame, seq: sent }
}

const send = (frame: NavFrame, retry = true) => {
  const numbered = next(frame)

  sendNav(numbered).catch(e => {
    logFailure("float nav", e)

    if (sent !== numbered.seq) {
      return
    }

    sent -= 1

    if (retry) {
      send(frame, false)
    } else {
      last = ""
    }
  })
}

let synced = $state(false)

const frameOf = (): NavFrame => ({ ...navState(), hosts: [] })

$effect(() => {
  const stop = getCurrentWebviewWindow().listen<NavFrame>("float:nav", ({ payload }) => {
    remotes.connect(payload.hosts)

    if (payload.origin !== origin) {
      origin = payload.origin
      sent = 0
    }

    if (payload.seq < sent) {
      return
    }

    last = navSignature(payload)
    synced = true
    nav.page = payload.page
    nav.agent = payload.agent
    nav.doc = payload.doc
    nav.table = payload.table
    nav.harness = payload.harness
    panes.open(payload.current)
  })

  stop.then(() => askNav()).catch(e => logFailure("float ask nav", e))

  return () => {
    stop.then(f => f())

    remotes.stop()
  }
})

$effect(() => {
  const frame = frameOf()

  if (synced && navSignature(frame) !== last) {
    last = navSignature(frame)
    send(frame)
  }
})

$effect(() => {
  if (nav.settingsOpen) {
    nav.settingsOpen = false
    send({ ...frameOf(), settings: nav.settingsTab })
  }
})

$effect(() => {
  if (nav.palette) {
    nav.palette = false
    send({ ...frameOf(), palette: true })
  }
})
</script>

<svelte:window oncontextmenu={handleContextMenu} />

<div class="window-frame flex h-dvh flex-col bg-base-200" data-frame>
  <header class="flex h-9 shrink-0 items-center justify-end gap-1 px-1.5" data-tauri-drag-region>
    <IconButton
      icon={pinned ? "lucide:pin-off" : "lucide:pin"}
      label={pinned ? m.float_unpin() : m.float_pin()}
      aria-pressed={pinned}
      class={[pinned && "text-primary"]}
      onclick={async () => {
        await win.setAlwaysOnTop(!pinned)
        pinned = !pinned
      }}
    />
    <IconButton icon="lucide:panel-bottom-close" label={m.float_dock()} onclick={() => win.close()} />
  </header>
  <div class="flex min-h-0 flex-1 px-2 pb-2" data-shell>
    <Sidebar floated />
  </div>
</div>

<ContextMenu />

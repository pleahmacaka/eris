import { launchedComponents } from "@atrix/core/components.ts"
import { logFailure } from "@atrix/core/logging.ts"
import { desktop, platform } from "@atrix/core/platform.ts"
import { setShareWatch } from "@atrix/core/share.ts"
import { remoteHost, serveWindow } from "#lib/p2p/float.svelte.ts"
import { hostById, hostList, LOCAL } from "#lib/p2p/hosts.svelte.ts"
import type { HostEvent } from "#lib/p2p/protocol.ts"
import { importEris } from "./eris.ts"
import { startReminders } from "./reminders.ts"
import { sharedTags } from "./shared.svelte.ts"
import { putEvent } from "./store.ts"
import { type Todo, todoEvent } from "./todo.ts"

const BARS = ["taskbar", "topbar"]

const PANEL_EVENTS = new Set<HostEvent["type"]>(["state", "ds", "kg"])

const SHARE_CHECK_MS = 30_000

let started = false

const watchSharing = async () => {
  const tags = await sharedTags(hostList().map(h => h.view))

  await setShareWatch(tags.some(t => t.hideWhileSharing))
}

export const startDesktopCalendar = () => {
  if (!desktop || started) {
    return
  }

  started = true

  const check = () =>
    watchSharing().catch(e => logFailure("calendar share watch", e))

  const local = hostById(LOCAL)

  if (local) {
    importEris(local).catch(e => logFailure("eris import", e))
  }

  startReminders()
  for (const bar of BARS) {
    serveWindow(bar, event => PANEL_EVENTS.has(event.type))
  }

  if (platform !== "windows") {
    return
  }

  launchedComponents()
    .then(({ shell }) => {
      if (shell) {
        check()
        setInterval(check, SHARE_CHECK_MS)
      }
    })
    .catch(e => logFailure("calendar share watch", e))
}

export const addTodoInMain = async (todo: Todo) => {
  const remote = remoteHost(LOCAL)

  try {
    await remote.ready
    await putEvent(remote.view, todoEvent(todo))
  } finally {
    remote.stop()
  }
}

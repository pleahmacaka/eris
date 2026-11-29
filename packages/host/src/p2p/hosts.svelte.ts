import { logFailure } from "@atrix/core/logging.ts"
import { desktop } from "@atrix/core/platform.ts"
import { settings } from "@atrix/core/store/settings.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { HostView } from "./hostView.svelte.ts"
import { sync } from "./sync.svelte.ts"

export const LOCAL = "local"

export type HostEntry = { id: string; name: string; view: HostView }

const registry = $state<{ local: HostView | null }>({ local: null })

export const startLocalHost = async () => {
  if (!desktop || registry.local) {
    return
  }

  const { Host } = await import("#lib/acp/host.ts")
  const host = new Host()
  const view = new HostView(LOCAL, request =>
    host.handle(request).catch((e: unknown) => {
      logFailure(`host ${request.op}`, e)
      throw e
    }),
  )

  host.subscribe(view.apply)
  sync.serve(host)
  await view.refresh()
  registry.local = view
}

let adopted = $state.raw<HostEntry[]>([])

export const adoptLocal = (view: HostView | null) => {
  registry.local = view
}

export const adoptRemotes = (entries: HostEntry[]) => {
  adopted = entries
}

export const hostList = (): HostEntry[] => [
  ...(registry.local
    ? [
        {
          id: LOCAL,
          name: m.shell_this_device({ name: settings.deviceName }),
          view: registry.local,
        },
      ]
    : []),
  ...adopted,
  ...[...sync.hosts].map(([id, view]) => ({
    id,
    name: sync.peers.get(id)?.name ?? m.shell_device(),
    view,
  })),
]

export const hostById = (id: string) => hostList().find(h => h.id === id)?.view

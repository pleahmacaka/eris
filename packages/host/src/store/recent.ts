import { Stored } from "@atrix/core/store/stored.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { z } from "zod"
import { chats } from "#lib/chat/chats.svelte.ts"
import { brandIcon } from "#lib/harness/brands.ts"
import { hostList, LOCAL } from "#lib/p2p/hosts.svelte.ts"
import { keyOf } from "./keys.ts"
import type { Current } from "./nav.svelte.ts"

export type Recent = {
  key: string
  current: NonNullable<Current>
  title: string
  source: string
  icon: string
  running: boolean
  live: boolean
  harness: string | null
  device: string | null
  cwd: string | null
  at: number
}

const sessions = (): Recent[] =>
  hostList().flatMap(host => {
    const harnesses = host.view.state?.harnesses ?? []
    const external = new Map(
      (host.view.state?.external ?? []).map(e => [e.id, e.busy]),
    )
    const describe = (harness: string) => {
      const found = harnesses.find(h => h.id === harness)

      return {
        device: host.id === LOCAL ? null : host.name,
        source: m.shell_source({
          host: host.name,
          harness: found?.name ?? harness,
        }),
        icon: brandIcon(found?.base ?? harness),
      }
    }
    const open = (host.view.state?.open ?? []).map(s => ({
      key: `${host.id}:${s.id}`,
      current: { kind: "session" as const, host: host.id, id: s.id },
      harness: s.harness,
      cwd: s.cwd,
      title: s.title || m.common_untitled(),
      running: s.running || external.get(s.id) === true,
      live: true,
      at: Number.MAX_SAFE_INTEGER,
      ...describe(s.harness),
    }))
    const listed = Object.entries(host.view.lists).flatMap(([harness, list]) =>
      list.map(s => ({
        key: `${host.id}:${s.sessionId}`,
        current: { kind: "session" as const, host: host.id, id: s.sessionId },
        harness,
        cwd: s.cwd,
        title: s.title || m.common_untitled(),
        running: external.get(s.sessionId) === true,
        live: external.has(s.sessionId),
        at: Math.max(
          s.updatedAt ? Date.parse(s.updatedAt) : 0,
          host.view.state?.turns?.[s.sessionId]?.at ?? 0,
        ),
        ...describe(harness),
      })),
    )

    return [...new Map([...listed, ...open].map(r => [r.key, r])).values()]
  })

export const titles = new Stored("title:", "", z.string())

export const recents = (): Recent[] =>
  [
    ...sessions(),
    ...chats.list.map(c => ({
      key: c.id,
      current: { kind: "chat" as const, id: c.id },
      harness: null,
      device: null,
      cwd: null,
      title: c.title,
      source: c.model,
      icon: "lucide:message-square",
      running: false,
      live: true,
      at: c.at,
    })),
  ]
    .map(r => ({ ...r, title: titles.get(r.key) || r.title }))
    .toSorted((a, b) => b.at - a.at)

export const describe = (current: Current) => {
  if (current?.kind === "session" && current.agent) {
    const { agent, ...session } = current
    const base = recents().find(r => r.key === keyOf(session))

    return base
      ? { ...base, key: keyOf(current), title: agent.description, current }
      : undefined
  }

  return current ? recents().find(r => r.key === keyOf(current)) : undefined
}

import { persist, persisted } from "@atrix/core/store/stored.svelte.ts"
import { z } from "zod"
import { hostList } from "#lib/p2p/hosts.svelte.ts"
import { type Recent, recents } from "./recent.ts"
import { unread } from "./unread.svelte.ts"

export type Status = "waiting" | "running" | "done" | "idle"

export type Row = {
  item: Recent
  id: string
  status: Status
  turn: number
  pinned: boolean
  at: number
  since: number | null
  subagents: { id: string; description: string }[]
}

const PINS = "pins:conversations"

const readPins = () => persisted<string[]>(PINS, [], z.array(z.string()))

const pins = $state({ keys: readPins() })

export const setPinned = (key: string, pinned: boolean) => {
  const rest = pins.keys.filter(k => k !== key)

  pins.keys = pinned ? [...rest, key] : rest

  try {
    persist(PINS, pins.keys, [])
  } catch {}
}

addEventListener("storage", e => {
  if (e.key === PINS || e.key === null) {
    pins.keys = readPins()
  }
})

const timeOf = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0)

const sessionRows = (all: Recent[], kept: Set<string>): Row[] => {
  const byHost = Map.groupBy(all, r =>
    r.current.kind === "session" ? r.current.host : null,
  )

  return hostList().flatMap(host => {
    const state = host.view.state
    const turns = state?.turns ?? {}
    const open = new Map((state?.open ?? []).map(s => [s.id, s]))
    const external = new Map((state?.external ?? []).map(e => [e.id, e]))
    const listed = new Map(
      Object.values(host.view.lists)
        .flat()
        .map(l => [l.sessionId, timeOf(l.updatedAt)]),
    )

    return (byHost.get(host.id) ?? []).flatMap(item => {
      const id = item.current.id
      const summary = open.get(id)

      if (!summary && !kept.has(item.key)) {
        return []
      }

      const turn = turns[id] ?? { turn: 0, seen: 0 }
      const waiting = !!summary?.waiting || !!external.get(id)?.waiting
      const status: Status = waiting
        ? "waiting"
        : item.running
          ? "running"
          : turn.turn > turn.seen
            ? "done"
            : "idle"
      const at = Math.max(
        summary?.since ?? 0,
        turn.at ?? 0,
        listed.get(id) ?? 0,
      )

      return [
        {
          item,
          id,
          status,
          turn: turn.turn,
          pinned: false,
          at,
          since: summary?.since ?? (at > 0 ? at : null),
          subagents: summary?.subagents ?? [],
        },
      ]
    })
  })
}

const chatRow = (item: Recent): Row => ({
  item,
  id: item.current.id,
  status: unread.has(item.key) ? "done" : "idle",
  turn: 0,
  pinned: false,
  at: item.at,
  since: item.at > 0 ? item.at : null,
  subagents: [],
})

const tierOf = (row: Row) => {
  if (row.status === "running" || row.status === "waiting") {
    return 0
  }

  return row.item.device ? 1 : 2
}

const byPriority = (a: Row, b: Row) => tierOf(a) - tierOf(b) || b.at - a.at

export const conversations = () => {
  const kept = new Set(pins.keys)
  const all = recents()
  const rows = [
    ...sessionRows(all, kept),
    ...all.filter(r => r.current.kind === "chat").map(chatRow),
  ].map(r => ({ ...r, pinned: kept.has(r.item.key) }))
  const byKey = new Map(rows.map(r => [r.item.key, r]))

  return {
    pinned: pins.keys.flatMap(key => byKey.get(key) ?? []),
    recent: rows.filter(r => !r.pinned).toSorted(byPriority),
  }
}

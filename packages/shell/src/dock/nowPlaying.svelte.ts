import { persist, persisted } from "@eris/core/store/stored.svelte.ts"
import { listen } from "@tauri-apps/api/event"
import { z } from "zod"
import * as native from "#lib/native/index.js"
import {
  type MediaAction,
  type MediaStatus,
  type MediaTimeline,
  mediaCommand,
  mediaSeek,
  mediaStatus,
  mediaTimeline,
} from "#lib/native/media.js"
import { type DockGroup, dockAwake } from "./dock.svelte"
import { latest } from "./sound"

const POLL = 30_000

const SETTLE = 1_000

const TIMELINE_POLL = 3_000

const TICK = 500

const FOLDED_KEY = "dock-media-folded"

const fileName = (path: string) =>
  (path.split(/[\\/]/).at(-1) ?? "").toLowerCase()

const playedBy = (path: string, source: string) => {
  const exe = fileName(path)
  const id = source.toLowerCase()

  return exe !== "" && (exe === id || id.includes(exe.replace(/\.exe$/, "")))
}

class NowPlaying {
  status = $state<MediaStatus | null>(null)

  failed = $state(false)

  volume = $state<native.Volume | null>(null)

  private sessionId: string | null = null

  private sendLevel = latest((level: number) =>
    this.sessionId
      ? native.setSessionVolume(this.sessionId, level)
      : Promise.resolve(),
  )

  readVolume = async () => {
    const source = this.status?.source
    const mixer = await native.audioMixer().catch(() => null)
    const session = source
      ? mixer?.sessions.find(s => !s.system && playedBy(s.path, source))
      : undefined

    this.sessionId = session?.id ?? null
    this.volume = session
      ? { level: session.level, muted: session.muted }
      : null
  }

  setLevel = (next: number) => {
    if (!this.sessionId) {
      return
    }

    const clamped = Math.min(1, Math.max(0, Math.round(next * 100) / 100))

    this.volume = { level: clamped, muted: false }
    this.sendLevel(clamped)
  }

  folded = $state(persisted(FOLDED_KEY, false, z.boolean()))

  toggleFolded = () => {
    this.folded = !this.folded
    persist(FOLDED_KEY, this.folded, false)
  }

  timeline = $state<MediaTimeline | null>(null)

  private now = $state(0)

  private readAt = 0

  private seekUntil = 0

  private watchers = 0

  duration = $derived(
    this.timeline ? this.timeline.end - this.timeline.start : 0,
  )

  elapsed = $derived.by(() => {
    const t = this.timeline

    if (!t) {
      return 0
    }

    const position = t.position + (this.now - this.readAt) * t.rate

    return Math.min(t.end, Math.max(t.start, position)) - t.start
  })

  private generation = 0

  private settleUntil = 0

  private users = 0

  private stop: (() => void) | null = null

  refresh = async () => {
    const at = this.generation
    const next = await mediaStatus().catch(() => null)

    if (at === this.generation && Date.now() >= this.settleUntil) {
      this.status = next
      this.failed = false
    }

    if (this.watchers > 0) {
      await this.readTimeline()
    }
  }

  private place = (timeline: MediaTimeline | null) => {
    this.readAt = performance.now()
    this.now = this.readAt
    this.timeline = timeline
  }

  readTimeline = async () => {
    const next = await mediaTimeline().catch(() => null)

    if (this.watchers > 0 && Date.now() >= this.seekUntil) {
      this.place(next)
    }
  }

  watchTimeline = () => {
    this.watchers += 1
    void this.readTimeline()

    const read = setInterval(this.readTimeline, TIMELINE_POLL)
    const tick = setInterval(() => {
      this.now = performance.now()
    }, TICK)

    return () => {
      clearInterval(read)
      clearInterval(tick)
      this.watchers -= 1

      if (this.watchers === 0) {
        this.timeline = null
      }
    }
  }

  seek = async (offset: number) => {
    const t = this.timeline

    if (!t) {
      return
    }

    const position = t.start + Math.min(this.duration, Math.max(0, offset))

    this.place({ ...t, position })
    this.seekUntil = Date.now() + SETTLE

    const sent = await mediaSeek(position)
      .then(() => true)
      .catch(() => false)

    this.failed = !sent

    if (!sent) {
      this.seekUntil = 0
      await this.readTimeline()

      return
    }

    // the session acks the request before its timeline moves, so an immediate read snaps back
    setTimeout(() => void this.readTimeline(), SETTLE)
  }

  send = async (action: MediaAction) => {
    const previous = $state.snapshot(this.status)

    this.generation += 1

    if (this.status && action === "playpause") {
      this.status.playing = !this.status.playing
      this.settleUntil = Date.now() + SETTLE
    }

    const sent = await mediaCommand(action)
      .then(() => true)
      .catch(() => false)

    this.failed = !sent

    if (!sent) {
      this.settleUntil = 0
      this.status = previous

      return
    }

    // SMTC acks delivery, not playback, so a read here still returns the old status
    if (action !== "playpause") {
      await this.refresh()
    } else {
      setTimeout(() => void this.refresh(), SETTLE)
    }
  }

  start = () => {
    this.users += 1

    if (!this.stop) {
      const changed = listen("media-changed", () => void this.refresh())
      const poll = $effect.root(() => {
        $effect(() => {
          if (!dockAwake.visible) {
            return
          }

          this.refresh()

          const timer = setInterval(this.refresh, POLL)

          return () => clearInterval(timer)
        })
      })

      this.stop = () => {
        poll()
        changed.then(off => off()).catch(() => undefined)
      }
    }

    return () => {
      this.users -= 1

      if (this.users === 0) {
        this.stop?.()
        this.stop = null
      }
    }
  }
}

export const nowPlaying = new NowPlaying()

export const plays = (group: DockGroup, status: MediaStatus | null) => {
  const source = status?.source.toLowerCase()

  if (!source) {
    return false
  }

  if (group.windows.some(w => w.app_id?.toLowerCase() === source)) {
    return true
  }

  if (group.path.toLowerCase().endsWith(source)) {
    return true
  }

  return (
    source.endsWith(".exe") &&
    (fileName(group.path) === source ||
      group.windows.some(w => fileName(w.process) === source))
  )
}

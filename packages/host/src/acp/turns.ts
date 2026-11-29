import { native } from "@atrix/core/native.ts"
import { m } from "@atrix/i18n/messages.js"
import { join } from "@tauri-apps/api/path"
import { z } from "zod"
import type { Turn } from "#lib/p2p/protocol.ts"

const TURN_LIMIT = 500

const turnSchema = z.object({
  turn: z.number().int().min(0),
  seen: z.number().int().min(0),
  at: z.number().int().min(0).optional(),
})

const docSchema = z.object({
  turns: z
    .record(z.string(), z.unknown())
    .catch({})
    .transform(entries =>
      Object.fromEntries(
        Object.entries(entries).flatMap(([id, value]) => {
          const turn = turnSchema.safeParse(value)

          return turn.success ? [[id, turn.data]] : []
        }),
      ),
    ),
})

type Doc = z.infer<typeof docSchema>

export class Turns {
  #doc: Doc = { turns: {} }

  #path = ""

  #running = new Set<string>()

  load = async (home: string) => {
    const path = await join(home, ".atrix", "turns.json")
    const raw = await native<string | null>("read_text", { path })

    this.#doc = docSchema.parse(raw ? JSON.parse(raw) : {})
    this.#path = path
  }

  get turns(): Record<string, Turn> {
    return structuredClone(this.#doc.turns)
  }

  #saving: Promise<unknown> = Promise.resolve()

  #save = () => {
    if (!this.#path) {
      return Promise.reject(new Error(m.error_turns_unreadable()))
    }

    const content = JSON.stringify(this.#doc, null, 2)

    this.#saving = this.#saving
      .catch(() => {})
      .then(() => native("write_text", { path: this.#path, content }))

    return this.#saving
  }

  seen = async (sessionId: string, turn: number) => {
    if (!this.#path) {
      throw new Error(m.error_turns_unreadable())
    }

    const entry = this.#doc.turns[sessionId] ?? { turn: 0, seen: 0 }

    entry.seen = Math.max(0, Math.min(turn, entry.turn))
    this.#doc.turns[sessionId] = entry
    await this.#save()
  }

  track = (running: Set<string>, present: Set<string>) => {
    const finished = [...this.#running].filter(
      id => !running.has(id) && present.has(id),
    )

    this.#running = running

    if (finished.length === 0) {
      return
    }

    for (const id of finished) {
      const entry = this.#doc.turns[id] ?? { turn: 0, seen: 0 }

      entry.turn++
      entry.at = Date.now()
      delete this.#doc.turns[id]
      this.#doc.turns[id] = entry
    }

    const ids = Object.keys(this.#doc.turns)

    for (const id of ids.slice(0, Math.max(0, ids.length - TURN_LIMIT))) {
      delete this.#doc.turns[id]
    }

    this.#save().catch(() => {})
  }
}

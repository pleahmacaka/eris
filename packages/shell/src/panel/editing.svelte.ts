import { prefs } from "@atrix/host/calendar/calendar.svelte.ts"
import { DEFAULT_REMINDER, type Scope } from "@atrix/host/calendar/types.ts"
import { untrack } from "svelte"
import {
  type Draft,
  draftFrom,
  eventFrom,
  isValid,
  type Seed,
} from "./draft.ts"
import type { Panel } from "./panel.svelte.ts"

export type Field = "date" | "repeat" | "reminder" | "tags" | "task" | "add"

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)

const BLANK_SEED: Seed = { day: new Date(), span: 0, parent: null }

export class EditSession {
  draft = $state<Draft>(draftFrom(null, BLANK_SEED, null))

  open = $state<Field | null>(null)

  writingNotes = $state(false)

  readonly key: string

  readonly #panel: Panel

  #scope: Scope | null = null

  #seen: number | undefined

  constructor(panel: Panel, key: string) {
    this.#panel = panel
    this.key = key
    this.draft = untrack(this.baseline)
    this.#seen = untrack(() => panel.openEvent?.updatedAt)
  }

  get event() {
    return this.#panel.openEvent
  }

  get #seed(): Seed {
    const view = this.#panel.view

    return view.kind === "new"
      ? view
      : { day: this.#panel.selected, span: 0, parent: null }
  }

  baseline = () => draftFrom(this.event, this.#seed, prefs.reminder)

  sync = () => {
    const current = this.event

    if (current?.updatedAt === this.#seen) {
      return
    }

    this.#seen = current?.updatedAt

    untrack(() => {
      if (
        current &&
        this.open === null &&
        !this.writingNotes &&
        document.activeElement?.tagName !== "INPUT"
      ) {
        this.draft = this.baseline()
      }
    })
  }

  #matches = (next: Draft) => this.event !== null && same(this.baseline(), next)

  get dirty() {
    return !same(this.baseline(), this.draft)
  }

  commit = async () => {
    const panel = this.#panel
    const current = this.event

    if (
      !isValid(this.draft, current?.title ?? null) ||
      this.#matches(this.draft) ||
      (!current && !this.dirty)
    ) {
      return
    }

    if (!current) {
      if (panel.view.kind === "new") {
        await panel.createEvent(eventFrom(this.draft, null, Date.now()))
      }

      return
    }

    if (
      current.seriesDate &&
      current.notesSync &&
      this.#matches({ ...this.draft, notes: current.notes })
    ) {
      await panel.shareNotes(current, this.draft.notes)

      return
    }

    if (current.seriesDate && !this.#scope) {
      this.#scope = await panel.askScope("edit")

      if (!this.#scope) {
        this.draft = this.baseline()

        return
      }
    }

    const occurrence = this.event

    if (!occurrence) {
      return
    }

    const stored = await panel.stored(occurrence.id)
    const latest = this.event

    if (!latest) {
      return
    }

    await panel.commitEvent(
      latest,
      eventFrom(this.draft, stored, Date.now()),
      this.#scope,
    )
  }

  change = (next: Partial<Draft>) => {
    this.draft = { ...this.draft, ...next }
    void this.commit()
  }

  toggle = (field: Field) => {
    this.open = this.open === field ? null : field
  }

  addField = (field: Field) => {
    if (field === "task") {
      this.change({ task: true })
      this.open = null

      return
    }

    if (field === "reminder") {
      this.change({ reminder: prefs.reminder ?? DEFAULT_REMINDER })
    }

    this.open = field
  }
}

export const editingState = (panel: Panel) => {
  const session = panel.sessionFor(untrack(() => panel.detailKey))

  $effect(() => session.sync())

  $effect(() => {
    if (panel.asking) {
      untrack(() => {
        session.open = null
      })
    }
  })

  return session
}

export type EditingState = EditSession

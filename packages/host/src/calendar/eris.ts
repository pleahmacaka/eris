import { invoke } from "@tauri-apps/api/core"
import { z } from "zod"
import type { Backend } from "#lib/datasource/client.ts"
import { prefs } from "./calendar.svelte.ts"
import { parseLocal } from "./dates.ts"
import { insertEvents, putTag, readMeta, writeMeta } from "./store.ts"
import { COLOR_KEYS } from "./tags.ts"
import {
  type CalendarEvent,
  RECURRENCES,
  SHIFTS,
  TIME_PICKERS,
} from "./types.ts"

const IMPORTED = "eris_import"

const EVENTS = "events/"

const text = z.string().catch("")

const optionalText = z.string().nullable().catch(null)

const strings = z.array(z.string()).catch([])

const stamp = z.number().catch(0)

const erisEvent = z.object({
  id: z.string().min(1),
  title: text,
  notes: text,
  start: z.string(),
  end: z.string(),
  allDay: z.boolean().catch(false),
  color: optionalText,
  reminderMinutes: z.number().int().min(0).nullable().catch(null),
  order: z.number().int().nullable().catch(null),
  recurrence: z.enum(RECURRENCES).catch("none"),
  tags: strings,
  parentId: optionalText,
  exdates: strings,
  until: optionalText,
  shift: z.enum(SHIFTS).nullable().catch(null),
  seriesId: optionalText,
  originalDate: optionalText,
  task: z.boolean().catch(false),
  done: strings,
  notesSync: z.boolean().catch(false),
  group: optionalText,
  updatedAt: stamp,
})

const erisTag = z.object({
  id: z.string().min(1),
  name: text,
  color: optionalText,
  hideWhileSharing: z.boolean().catch(false),
})

const erisCalendar = z.object({
  region: z.string().catch("system"),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).catch(0),
  showWeekNumbers: z.boolean().catch(false),
  reminderMinutes: z.number().int().min(0).catch(0),
  timePicker: z.enum(TIME_PICKERS).catch("wheel"),
  tags: z.array(z.unknown()).catch([]),
})

const erisSettings = z.object({
  profile: z.object({ calendar: erisCalendar }),
})

const bundle = z.object({ data: z.string(), settings: z.string().nullable() })

const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const parsedAll = <T>(schema: z.ZodType<T>, values: unknown[]) =>
  values.flatMap(value => {
    const parsed = schema.safeParse(value)

    return parsed.success ? [parsed.data] : []
  })

const entries = (data: unknown, prefix: string) =>
  data && typeof data === "object"
    ? Object.entries(data)
        .filter(([key]) => key.startsWith(prefix))
        .map(([, value]) => value)
    : []

const eventColor = (color: string | null) =>
  COLOR_KEYS.find(key => key !== "" && key === color) ?? ""

const validDate = (value: string) => !Number.isNaN(parseLocal(value).getTime())

const toEvent = (
  source: z.infer<typeof erisEvent>,
  now: number,
): CalendarEvent => ({
  id: source.id,
  title: source.title,
  notes: source.notes,
  start: source.start,
  end: source.end,
  allDay: source.allDay,
  color: eventColor(source.color),
  recurrence: source.recurrence,
  tags: source.tags,
  exdates: source.exdates,
  until: source.until,
  shift: source.shift,
  seriesId: source.seriesId,
  originalDate: source.originalDate,
  notesSync: source.notesSync,
  reminder: source.allDay ? null : source.reminderMinutes,
  task: source.task,
  done: source.done,
  parentId: source.parentId,
  group: source.group,
  order: source.order,
  createdBy: "",
  updatedAt: source.updatedAt || now,
})

const applySettings = async (backend: Backend, raw: string | null) => {
  const parsed = erisSettings.safeParse(raw ? json(raw) : null)

  if (!parsed.success) {
    return
  }

  const calendar = parsed.data.profile.calendar

  for (const tag of parsedAll(erisTag, calendar.tags)) {
    await putTag(backend, { ...tag, color: eventColor(tag.color) })
  }

  prefs.update({
    region: calendar.region,
    weekStartsOn: calendar.weekStartsOn,
    weekNumbers: calendar.showWeekNumbers,
    reminder: calendar.reminderMinutes === 0 ? null : calendar.reminderMinutes,
    timePicker: calendar.timePicker,
  })
}

export const importEris = async (backend: Backend) => {
  if (await readMeta(backend, IMPORTED)) {
    return
  }

  const found = bundle.nullable().parse(await invoke("eris_data"))

  if (!found) {
    return
  }

  const data = json(found.data)
  const now = Date.now()
  const events = parsedAll(erisEvent, entries(data, EVENTS))
    .filter(e => validDate(e.start) && validDate(e.end))
    .map(e => toEvent(e, now))

  await insertEvents(backend, events)
  await applySettings(backend, found.settings)
  await writeMeta(backend, IMPORTED, new Date(now).toISOString())
}

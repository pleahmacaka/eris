import { and, asc, eq, gte, inArray, isNull, lt, ne, or } from "drizzle-orm"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { type Backend, datasource } from "#lib/datasource/client.ts"
import {
  addDays,
  dateKey,
  dateTimeKey,
  parseLocal,
  startOfDay,
} from "./dates.ts"
import { allDayDraft } from "./draft.ts"
import { expand } from "./occurrence.ts"
import {
  type CalendarEvent,
  type HolidayCheck,
  RECURRENCES,
  type Recurrence,
  SHIFT_LIMIT,
  SHIFTS,
  type Shift,
} from "./types.ts"

export const CALENDAR = "calendar"

export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  start: text("start").notNull(),
  end: text("end").notNull(),
  allDay: integer("all_day", { mode: "boolean" }).notNull(),
  note: text("note").notNull(),
  color: text("color").notNull(),
  createdBy: text("created_by").notNull(),
  recurrence: text("recurrence").notNull(),
  exdates: text("exdates", { mode: "json" }).$type<string[]>().notNull(),
  until: text("until"),
  shift: text("shift").notNull(),
  seriesId: text("series_id"),
  originalDate: text("original_date"),
  tags: text("tags", { mode: "json" }).$type<string[]>().notNull(),
  notesSync: integer("notes_sync", { mode: "boolean" }).notNull(),
  reminder: integer("reminder"),
  task: integer("task", { mode: "boolean" }).notNull(),
  done: text("done", { mode: "json" }).$type<string[]>().notNull(),
  parentId: text("parent_id"),
  group: text("group_id"),
  order: integer("sort_order"),
  updatedAt: integer("updated_at").notNull(),
})

export const tags = sqliteTable("tags", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  hideWhileSharing: integer("hide_while_sharing", {
    mode: "boolean",
  }).notNull(),
})

const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
})

const legacyTasks = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  done: integer("done", { mode: "boolean" }).notNull(),
  due: text("due"),
  createdBy: text("created_by").notNull(),
  updatedAt: integer("updated_at").notNull(),
})

type EventRow = typeof events.$inferSelect

export type EventTag = typeof tags.$inferSelect

export type EventInput = {
  title: string
  start: string
  end: string
  allDay?: boolean
  note?: string
  color?: string
  recurrence?: Recurrence
  until?: string | null
  shift?: Shift | null
  tags?: string[]
  reminder?: number | null
}

const CREATE_EVENTS = `CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  "start" TEXT NOT NULL,
  "end" TEXT NOT NULL,
  all_day INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT ''
)`

const EVENT_COLUMNS: [string, string][] = [
  ["recurrence", "TEXT NOT NULL DEFAULT 'none'"],
  ["exdates", "TEXT NOT NULL DEFAULT '[]'"],
  ["until", "TEXT"],
  ["shift", "TEXT NOT NULL DEFAULT ''"],
  ["series_id", "TEXT"],
  ["original_date", "TEXT"],
  ["tags", "TEXT NOT NULL DEFAULT '[]'"],
  ["notes_sync", "INTEGER NOT NULL DEFAULT 0"],
  ["updated_at", "INTEGER NOT NULL DEFAULT 0"],
  ["reminder", "INTEGER"],
  ["task", "INTEGER NOT NULL DEFAULT 0"],
  ["done", "TEXT NOT NULL DEFAULT '[]'"],
  ["parent_id", "TEXT"],
  ["group_id", "TEXT"],
  ["sort_order", "INTEGER"],
]

const CREATE_TAGS = `CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT ''
)`

const TAG_COLUMNS: [string, string][] = [
  ["hide_while_sharing", "INTEGER NOT NULL DEFAULT 0"],
]

const CREATE_META = `CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
)`

const DEFAULT_TAGS = [
  ["todo", "warning"],
  ["personal", "success"],
  ["work", "info"],
]

const ready = new WeakMap<Backend, Promise<void>>()

const tableNames = async (backend: Backend) => {
  const { rows } = await backend.dsQuery(
    CALENDAR,
    "SELECT name FROM sqlite_master WHERE type = 'table'",
    [],
  )

  return new Set(rows.map(r => String(r[0])))
}

const addColumns = async (
  backend: Backend,
  table: string,
  columns: [string, string][],
) => {
  const { rows } = await backend.dsQuery(
    CALENDAR,
    `SELECT name FROM pragma_table_info('${table}')`,
    [],
  )
  const present = new Set(rows.map(r => String(r[0])))

  for (const [name, type] of columns) {
    if (!present.has(name)) {
      await backend.dsExecute(
        CALENDAR,
        `ALTER TABLE ${table} ADD COLUMN ${name} ${type}`,
        [],
      )
    }
  }
}

const dueDay = (due: string | null) => {
  const day = due ? parseLocal(due) : new Date()

  return Number.isNaN(day.getTime()) ? new Date() : day
}

const moveTasks = async (backend: Backend) => {
  const db = datasource(backend, CALENDAR)

  for (const task of await db.select().from(legacyTasks)) {
    const event = allDayDraft(dueDay(task.due), task.title)

    await db
      .insert(events)
      .values(
        toRow({
          ...event,
          id: task.id,
          task: true,
          done: task.done ? [event.start] : [],
          createdBy: task.createdBy,
          updatedAt: task.updatedAt,
        }),
      )
      .onConflictDoNothing()
  }

  await backend.dsExecute(CALENDAR, "DROP TABLE tasks", [])
}

const prepare = async (backend: Backend) => {
  if (!(await backend.dsList()).includes(CALENDAR)) {
    await backend.dsCreate(CALENDAR)
  }

  const existing = await tableNames(backend)

  await backend.dsExecute(CALENDAR, CREATE_EVENTS, [])
  await addColumns(backend, "events", EVENT_COLUMNS)
  await backend.dsExecute(CALENDAR, CREATE_TAGS, [])
  await addColumns(backend, "tags", TAG_COLUMNS)
  await backend.dsExecute(CALENDAR, CREATE_META, [])

  if (existing.has("tasks")) {
    await moveTasks(backend)
  }

  if (!existing.has("tags")) {
    for (const [id, color] of DEFAULT_TAGS) {
      await backend.dsExecute(
        CALENDAR,
        "INSERT OR IGNORE INTO tags (id, name, color) VALUES (?, '', ?)",
        [id, color],
      )
    }
  }
}

const open = async (backend: Backend) => {
  let pending = ready.get(backend)

  if (!pending) {
    pending = prepare(backend)
    ready.set(backend, pending)
    pending.catch(() => ready.delete(backend))
  }

  await pending

  return datasource(backend, CALENDAR)
}

const opened = async (backend: Backend) =>
  ready.has(backend) || (await backend.dsList()).includes(CALENDAR)
    ? open(backend)
    : null

export const toIso = (value: string) => {
  const parsed = value.includes("T")
    ? new Date(value)
    : parseLocal(value.slice(0, 10))

  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`invalid_date: ${value}`)
  }

  return parsed.toISOString()
}

const recurrenceOf = (value: string): Recurrence =>
  RECURRENCES.find(r => r === value) ?? "none"

const shiftOf = (value: string | null | undefined): Shift | null =>
  SHIFTS.find(s => s === value) ?? null

const isDayKey = (value: string) => value.length === 10

// all-day rows written before date keys hold the instant of a local midnight
const storedDay = (value: string) =>
  isDayKey(value) ? parseLocal(value) : startOfDay(new Date(value))

const fromRow = (row: EventRow): CalendarEvent => ({
  id: row.id,
  title: row.title,
  notes: row.note,
  start: row.allDay
    ? dateKey(storedDay(row.start))
    : dateTimeKey(new Date(row.start)),
  end: row.allDay
    ? dateKey(addDays(storedDay(row.end), -1))
    : dateTimeKey(new Date(row.end)),
  allDay: row.allDay,
  color: row.color,
  recurrence: recurrenceOf(row.recurrence),
  tags: row.tags ?? [],
  exdates: row.exdates ?? [],
  until: row.until,
  shift: shiftOf(row.shift),
  seriesId: row.seriesId,
  originalDate: row.originalDate,
  notesSync: row.notesSync,
  reminder: row.reminder,
  task: row.task,
  done: row.done ?? [],
  parentId: row.parentId,
  group: row.group,
  order: row.order,
  createdBy: row.createdBy,
  updatedAt: row.updatedAt,
})

export const toRow = (event: CalendarEvent): EventRow => ({
  id: event.id,
  title: event.title,
  note: event.notes,
  start: event.allDay
    ? dateKey(parseLocal(event.start.slice(0, 10)))
    : parseLocal(event.start).toISOString(),
  end: event.allDay
    ? dateKey(addDays(parseLocal(event.end.slice(0, 10)), 1))
    : parseLocal(event.end).toISOString(),
  allDay: event.allDay,
  color: event.color,
  createdBy: event.createdBy,
  recurrence: event.recurrence,
  exdates: event.exdates,
  until: event.until,
  shift: event.shift ?? "",
  seriesId: event.seriesId,
  originalDate: event.originalDate,
  tags: event.tags,
  notesSync: event.notesSync,
  reminder: event.reminder,
  task: event.task,
  done: event.done,
  parentId: event.parentId,
  group: event.group,
  order: event.order,
  updatedAt: event.updatedAt,
})

export const fromInput = (
  input: EventInput,
  createdBy: string,
  id: string = crypto.randomUUID(),
): CalendarEvent => {
  const title = input.title.trim()
  const start = toIso(input.start)
  const end = toIso(input.end)

  if (!title) {
    throw new Error("invalid_title: title is empty")
  }

  if (end < start) {
    throw new Error("invalid_range: end is before start")
  }

  return fromRow({
    id,
    title,
    start,
    end,
    allDay: input.allDay ?? false,
    note: input.note ?? "",
    color: input.color ?? "",
    createdBy,
    recurrence: input.recurrence ?? "none",
    exdates: [],
    until: input.until ?? null,
    shift: input.shift ?? "",
    seriesId: null,
    originalDate: null,
    tags: input.tags ?? [],
    notesSync: false,
    reminder: input.reminder ?? null,
    task: false,
    done: [],
    parentId: null,
    group: null,
    order: null,
    updatedAt: Date.now(),
  })
}

const LOOKBACK_DAYS = SHIFT_LIMIT + 1

export const listEvents = async (
  backend: Backend,
  from: Date,
  to: Date,
  isHoliday?: HolidayCheck,
) => {
  const db = await opened(backend)

  if (!db) {
    return []
  }

  const reach = addDays(to, LOOKBACK_DAYS).toISOString()
  const rows = await db
    .select()
    .from(events)
    .where(
      or(
        and(
          eq(events.recurrence, "none"),
          lt(events.start, to.toISOString()),
          gte(events.end, from.toISOString()),
        ),
        and(
          ne(events.recurrence, "none"),
          lt(events.start, reach),
          or(
            isNull(events.until),
            gte(events.until, dateKey(addDays(from, -LOOKBACK_DAYS))),
          ),
        ),
      ),
    )
    .orderBy(asc(events.start))

  return expand(rows.map(fromRow), from, to, isHoliday)
}

export const allEvents = async (backend: Backend) => {
  const db = await opened(backend)

  return db ? (await db.select().from(events)).map(fromRow) : []
}

export const putEvent = async (backend: Backend, event: CalendarEvent) => {
  const db = await open(backend)
  const row = toRow(event)
  const { id, ...rest } = row

  await db
    .insert(events)
    .values(row)
    .onConflictDoUpdate({ target: events.id, set: rest })

  return id
}

export const insertEvents = async (backend: Backend, list: CalendarEvent[]) => {
  const db = await open(backend)

  for (const event of list) {
    await db.insert(events).values(toRow(event)).onConflictDoNothing()
  }
}

export const deleteEvents = async (backend: Backend, ids: string[]) => {
  const db = await open(backend)

  await db.delete(events).where(inArray(events.id, ids))
}

export const addEvent = async (
  backend: Backend,
  input: EventInput,
  createdBy: string,
) => {
  const event = fromInput(input, createdBy)

  await putEvent(backend, event)

  return event
}

export const listTags = async (backend: Backend): Promise<EventTag[]> => {
  const db = await opened(backend)

  return db ? db.select().from(tags).orderBy(asc(tags.id)) : []
}

export const putTag = async (backend: Backend, tag: EventTag) => {
  const db = await open(backend)
  const { id, ...rest } = tag

  await db
    .insert(tags)
    .values(tag)
    .onConflictDoUpdate({ target: tags.id, set: rest })

  return id
}

export const deleteTag = async (backend: Backend, id: string) => {
  const db = await open(backend)

  await db.delete(tags).where(eq(tags.id, id))
}

export const readMeta = async (backend: Backend, key: string) => {
  const db = await opened(backend)
  const [row] = db ? await db.select().from(meta).where(eq(meta.key, key)) : []

  return row?.value ?? null
}

export const writeMeta = async (
  backend: Backend,
  key: string,
  value: string,
) => {
  const db = await open(backend)

  await db
    .insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: meta.key, set: { value } })
}

export const RECURRENCES = [
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
  "yearly",
] as const

export type Recurrence = (typeof RECURRENCES)[number]

export const SHIFT_LIMIT = 14

export const SHIFTS = ["next", "previous"] as const

export type Shift = (typeof SHIFTS)[number]

export type Scope = "one" | "following" | "all"

export type CalendarEvent = {
  id: string
  title: string
  notes: string
  start: string
  end: string
  allDay: boolean
  color: string
  recurrence: Recurrence
  tags: string[]
  exdates: string[]
  until: string | null
  shift: Shift | null
  seriesId: string | null
  originalDate: string | null
  notesSync: boolean
  reminder: number | null
  task: boolean
  done: string[]
  parentId: string | null
  group: string | null
  order: number | null
  createdBy: string
  updatedAt: number
}

export type Occurrence = CalendarEvent & {
  seriesDate?: string
  shiftedFrom?: string
}

export type HolidayCheck = (day: Date) => boolean

export type SeriesChange = { put: CalendarEvent[]; remove: string[] }

export const REMINDERS = [null, 0, 5, 10, 15, 30, 60, 1440] as const

export const DEFAULT_REMINDER = 10

export const TIME_PICKERS = ["wheel", "clock"] as const

export type TimePicker = (typeof TIME_PICKERS)[number]

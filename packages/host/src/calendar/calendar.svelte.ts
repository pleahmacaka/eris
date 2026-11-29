import { persisted } from "@atrix/core/store/stored.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { getLocale } from "@atrix/i18n/runtime.js"
import { z } from "zod"
import { addDays, DAY_MS, startOfDay } from "./dates.ts"
import {
  blueSaturday,
  holidayCheck,
  holidaysOn,
  loadHolidays,
  regionOf,
  regions,
  restDayOf,
} from "./holidays.ts"
import { DEFAULT_REMINDER, TIME_PICKERS, type TimePicker } from "./types.ts"

export const WEEKS = 4

const PREFS = "calendar-prefs"

const prefsSchema = z.object({
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  weekNumbers: z.boolean(),
  region: z.string(),
  androidSync: z.boolean(),
  reminder: z.number().int().min(0).nullable().default(DEFAULT_REMINDER),
  timePicker: z.enum(TIME_PICKERS).default("wheel"),
})

type Prefs = z.infer<typeof prefsSchema>

type WeekStart = Prefs["weekStartsOn"]

const legacy = (key: string, fallback: string) =>
  localStorage.getItem(key) ?? fallback

const load = () =>
  persisted<Prefs>(
    PREFS,
    {
      weekStartsOn: legacy("calendar-week-start", "0") === "1" ? 1 : 0,
      weekNumbers: legacy("calendar-week-numbers", "off") === "on",
      region: legacy("calendar-region", "system"),
      androidSync: legacy("calendar-android-sync", "off") === "on",
      reminder: DEFAULT_REMINDER,
      timePicker: "wheel",
    },
    prefsSchema,
  )

const stored = load()

class CalendarPrefs {
  weekStartsOn = $state<WeekStart>(stored.weekStartsOn)

  weekNumbers = $state(stored.weekNumbers)

  region = $state(stored.region)

  androidSync = $state(stored.androidSync)

  reminder = $state<number | null>(stored.reminder)

  timePicker = $state<TimePicker>(stored.timePicker)

  #save = () => {
    try {
      localStorage.setItem(
        PREFS,
        JSON.stringify({
          weekStartsOn: this.weekStartsOn,
          weekNumbers: this.weekNumbers,
          region: this.region,
          androidSync: this.androidSync,
          reminder: this.reminder,
          timePicker: this.timePicker,
        } satisfies Prefs),
      )
    } catch {}
  }

  #apply = (next: Prefs) => {
    const moved = next.weekStartsOn !== this.weekStartsOn

    this.weekStartsOn = next.weekStartsOn
    this.weekNumbers = next.weekNumbers
    this.region = next.region
    this.androidSync = next.androidSync
    this.reminder = next.reminder
    this.timePicker = next.timePicker

    if (moved) {
      calendar.start = startFor(calendar.selected)
    }
  }

  reload = () => this.#apply(load())

  update = (change: Partial<Prefs>) => {
    this.#apply({ ...this.#current(), ...change })
    this.#save()
  }

  #current = (): Prefs => ({
    weekStartsOn: this.weekStartsOn,
    weekNumbers: this.weekNumbers,
    region: this.region,
    androidSync: this.androidSync,
    reminder: this.reminder,
    timePicker: this.timePicker,
  })

  setWeekStart = (day: WeekStart) => this.update({ weekStartsOn: day })

  setWeekNumbers = (on: boolean) => this.update({ weekNumbers: on })

  setRegion = (region: string) => this.update({ region })

  setAndroidSync = (on: boolean) => this.update({ androidSync: on })

  setReminder = (reminder: number | null) => this.update({ reminder })

  setTimePicker = (picker: TimePicker) => this.update({ timePicker: picker })
}

export const prefs = new CalendarPrefs()

addEventListener("storage", e => {
  if (e.key === PREFS || e.key === null) {
    prefs.reload()
  }
})

export const sameDay = (a: Date, b: Date) =>
  a.toDateString() === b.toDateString()

const weekOf = (d: Date) =>
  addDays(startOfDay(d), -((d.getDay() - prefs.weekStartsOn + 7) % 7))

export const weeksFrom = (start: Date) =>
  Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i))

export const isoWeek = (day: Date) => {
  const at = new Date(
    Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()),
  )

  at.setUTCDate(at.getUTCDate() + 4 - (at.getUTCDay() || 7))

  const yearStart = Date.UTC(at.getUTCFullYear(), 0, 1)

  return Math.ceil(((at.getTime() - yearStart) / DAY_MS + 1) / 7)
}

class HolidayView {
  ready = $state(false)

  region = $derived(this.ready ? regionOf(prefs.region) : "")

  isHoliday = $derived(this.ready ? holidayCheck(prefs.region) : () => false)

  restDay = $derived(this.ready ? restDayOf(this.region) : 0)

  load = () => loadHolidays().then(() => (this.ready = true))

  weekdayTone = (day: Date) =>
    day.getDay() === this.restDay
      ? "text-error"
      : blueSaturday(this.region) && day.getDay() === 6
        ? "text-info"
        : null

  dayTone = (day: Date) =>
    this.isHoliday(day) ? "text-error" : this.weekdayTone(day)

  names = (day: Date) =>
    this.ready ? holidaysOn(day, this.region, getLocale().split("-")[0]) : []

  regionOptions = () => [
    { value: "system", label: m.calendar_region_system() },
    ...regionNames(this.ready ? regions() : []),
  ]
}

type RegionOption = { value: string; label: string; keywords?: string[] }

const regionNames = (codes: string[]): RegionOption[] => {
  const names = new Intl.DisplayNames([getLocale()], { type: "region" })

  return codes.map(code => ({
    value: code,
    label: names.of(code) ?? code,
    keywords: [code],
  }))
}

export const holidays = new HolidayView()

const today = startOfDay(new Date())

const startFor = (day: Date) => addDays(weekOf(day), -7)

export const calendar = $state({ start: startFor(today), selected: today })

export const pick = (day: Date) => {
  calendar.selected = day

  const end = addDays(calendar.start, WEEKS * 7)

  if (day < calendar.start || day >= end) {
    calendar.start = startFor(day)
  }
}

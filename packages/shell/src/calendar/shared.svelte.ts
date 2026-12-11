import { untrack } from "svelte"
import type { CalendarHost } from "./host.svelte.ts"
import {
  allEvents,
  CALENDAR,
  type EventTag,
  listEvents,
  listTags,
} from "./store.ts"
import type { CalendarEvent, HolidayCheck, Occurrence } from "./types.ts"

export type SharedEvent = Occurrence & { host: CalendarHost }

export type SharedRecord = CalendarEvent & { host: CalendarHost }

const settle = async <T>(work: Promise<T[]>[]) => {
  const settled = await Promise.allSettled(work)
  const failed = settled.find(r => r.status === "rejected")

  if (failed && settled.every(r => r.status === "rejected")) {
    throw failed.reason
  }

  return settled.flatMap(r => (r.status === "fulfilled" ? r.value : []))
}

const byDay = (a: Occurrence, b: Occurrence) =>
  Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start)

export const listShared = async (
  hosts: CalendarHost[],
  from: Date,
  to: Date,
  isHoliday?: HolidayCheck,
): Promise<SharedEvent[]> =>
  settle(
    hosts.map(async host =>
      (await listEvents(host, from, to, isHoliday)).map(e => ({ ...e, host })),
    ),
  ).then(all => all.toSorted(byDay))

export const sharedTags = async (
  hosts: CalendarHost[],
): Promise<EventTag[]> => {
  const all = await settle(hosts.map(host => listTags(host)))

  return [...new Map(all.map(t => [t.id, t])).values()]
}

export const sharedRecords = (hosts: CalendarHost[]): Promise<SharedRecord[]> =>
  settle(
    hosts.map(async host =>
      (await allEvents(host)).map(event => ({ ...event, host })),
    ),
  )

const lastChange = new WeakMap<CalendarHost, object>()

const stamps = new WeakMap<object, number>()

let stamped = 0

const stampOf = (change: object | undefined) => {
  if (!change) {
    return 0
  }

  if (!stamps.has(change)) {
    stamps.set(change, ++stamped)
  }

  return stamps.get(change) ?? 0
}

const calendarKey = (hosts: CalendarHost[]) =>
  hosts
    .map(host => {
      const change = host.dsChange

      if (change && (change.name === null || change.name === CALENDAR)) {
        lastChange.set(host, change)
      }

      return `${host.id}#${host.instance}:${stampOf(lastChange.get(host))}`
    })
    .join(" ")

export const watchCalendar = <Q extends { hosts: CalendarHost[] }, T>(
  query: () => Q,
  fetch: (query: Q) => Promise<T>,
  onData: (data: T) => void,
  onError: (e: unknown) => void,
) => {
  let latest = 0

  const changed = $derived(calendarKey(query().hosts))

  $effect(() => {
    void changed

    const current = query()
    const run = ++latest

    untrack(() =>
      fetch(current).then(
        data => run === latest && onData(data),
        e => run === latest && onError(e),
      ),
    )
  })
}

export const watchShared = (
  query: () => {
    hosts: CalendarHost[]
    from: Date
    to: Date
    isHoliday: HolidayCheck
  },
  onData: (events: SharedEvent[], tags: EventTag[]) => void,
  onError: (e: unknown) => void,
) =>
  watchCalendar(
    query,
    ({ hosts, from, to, isHoliday }) =>
      Promise.all([listShared(hosts, from, to, isHoliday), sharedTags(hosts)]),
    ([events, tags]) => onData(events, tags),
    onError,
  )

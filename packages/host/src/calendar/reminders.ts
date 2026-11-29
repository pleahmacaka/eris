import { logFailure } from "@atrix/core/logging.ts"
import { platform } from "@atrix/core/platform.ts"
import { watchScreenShare } from "@atrix/core/share.ts"
import { m } from "@atrix/i18n/messages.js"
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification"
import { hostList } from "#lib/p2p/hosts.svelte.ts"
import { holidays } from "./calendar.svelte.ts"
import { addDays, parseLocal } from "./dates.ts"
import { eventSpan } from "./format.ts"
import { eventTitle } from "./labels.ts"
import { isDone } from "./occurrence.ts"
import { listShared, type SharedEvent, sharedTags } from "./shared.svelte.ts"
import { hiddenWhileSharing } from "./tags.ts"

const TICK_MS = 30_000

const CATCH_UP_MS = 5 * 60_000

const LOOKAHEAD_DAYS = 2

const MINUTE_MS = 60_000

const ALL_DAY_HOUR = 9

const remindAt = (event: SharedEvent) => {
  if (event.reminder === null) {
    return null
  }

  const start = parseLocal(event.start)

  if (event.allDay) {
    start.setHours(ALL_DAY_HOUR, 0, 0, 0)
  }

  return start.getTime() - event.reminder * MINUTE_MS
}

const keyOf = (event: SharedEvent) =>
  `${event.host.id}:${event.id}@${event.start}`

const allowed = async () =>
  (await isPermissionGranted()) || (await requestPermission()) === "granted"

export const startReminders = () => {
  const fired = new Set<string>()
  let last = Date.now()
  let sharing = false

  if (platform === "windows") {
    watchScreenShare(on => {
      sharing = on
    }).catch(e => logFailure("calendar reminder share", e))
  }

  const tick = async () => {
    const now = Date.now()
    const since = Math.max(last, now - CATCH_UP_MS)
    const hosts = hostList().map(h => h.view)
    const events = await listShared(
      hosts,
      new Date(since),
      addDays(new Date(now), LOOKAHEAD_DAYS),
      holidays.isHoliday,
    )

    last = now

    const due = events.filter(event => {
      const at = remindAt(event)

      return (
        at !== null &&
        at > since &&
        at <= now &&
        !isDone(event) &&
        !fired.has(keyOf(event))
      )
    })

    if (due.length === 0 || !(await allowed())) {
      return
    }

    const hidden = sharing
      ? hiddenWhileSharing(await sharedTags(hosts))
      : () => false

    for (const event of due) {
      fired.add(keyOf(event))
      sendNotification(
        hidden(event)
          ? { title: m.panel_reminder_private() }
          : {
              title: eventTitle(event),
              body: eventSpan(event, m.calendar_all_day()),
            },
      )
    }
  }

  const run = () => {
    tick().catch(e => logFailure("calendar reminders", e))
  }

  holidays
    .load()
    .catch(e => logFailure("calendar holidays", e))
    .finally(() => {
      run()
      setInterval(run, TICK_MS)
    })
}

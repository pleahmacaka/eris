<script lang="ts">
import { calendar, holidays, pick, sameDay } from "@atrix/host/calendar/calendar.svelte.ts"
import { addDays, parseLocal, startOfDay } from "@atrix/host/calendar/dates.ts"
import { clock, shortDay } from "@atrix/host/calendar/format.ts"
import { eventTitle } from "@atrix/host/calendar/labels.ts"
import { type SharedEvent, watchShared } from "@atrix/host/calendar/shared.svelte.ts"
import type { EventTag } from "@atrix/host/calendar/store.ts"
import { colorOf } from "@atrix/host/calendar/tags.ts"
import type { HostView } from "@atrix/host/p2p/hostView.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import EmptyState from "@atrix/ui/EmptyState.svelte"

let { hosts }: { hosts: HostView[] } = $props()

const HORIZON_DAYS = 30

let events = $state<SharedEvent[]>([])

let tags = $state<EventTag[]>([])

watchShared(
  () => {
    const now = new Date()

    return {
      hosts,
      from: now,
      to: addDays(now, HORIZON_DAYS),
      isHoliday: holidays.isHoliday,
    }
  },
  (found, known) => {
    events = found
    tags = known
  },
  () => {},
)

const label = (event: SharedEvent) => {
  const day = shortDay(parseLocal(event.start))

  return event.allDay ? day : `${day} ${clock(event.start)}`
}
</script>

<div class="flex flex-col gap-1 p-2">
  {#if events.length > 0}
    <ul class="flex flex-col" aria-label={m.calendar_upcoming()}>
      {#each events as event (`${event.host.id}:${event.id}:${event.start}`)}
        {@const start = parseLocal(event.start)}
        <li>
          <button
            type="button"
            class={[
              "flex w-full cursor-pointer items-start gap-2 rounded-field px-2 py-1.5 text-start text-sm",
              "transition-colors duration-140",
              sameDay(start, calendar.selected)
                ? "bg-primary/8 text-primary"
                : "hover:bg-base-content/8",
            ]}
            onclick={() => pick(startOfDay(start))}
          >
            <span
              class={["mt-1.5 size-2 shrink-0 rounded-full", colorOf(tags, event)]}
            ></span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate">{eventTitle(event)}</span>
              <span class="text-xs text-base-content/55 tabular-nums">
                {label(event)}
              </span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState icon="lucide:calendar-clock" text={m.calendar_upcoming_empty()} />
  {/if}
</div>

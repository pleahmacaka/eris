<script lang="ts">
import { pad } from "@atrix/host/calendar/dates.ts"
import { m } from "@atrix/i18n/messages.js"
import Popover from "@atrix/ui/Popover.svelte"

const STEP = 5

const SLOTS = 12

const OUTER = 42

const INNER = 27

let {
  value,
  label,
  onchange,
}: {
  value: string
  label: string
  onchange: (value: string) => void
} = $props()

const hour = $derived(Number(value.slice(0, 2)))

const minute = $derived(Number(value.slice(3, 5)))

let open = $state(false)

let picking = $state<"hour" | "minute">("hour")

$effect(() => {
  if (open) {
    picking = "hour"
  }
})

type Mark = { value: number; text: string; left: string; top: string }

const mark = (value: number, slot: number, radius: number): Mark => {
  const angle = (slot / SLOTS) * 2 * Math.PI

  return {
    value,
    text: pad(value),
    left: `${50 + radius * Math.sin(angle)}%`,
    top: `${50 - radius * Math.cos(angle)}%`,
  }
}

const hours = [
  ...Array.from({ length: SLOTS }, (_, i) => mark(i, i, OUTER)),
  ...Array.from({ length: SLOTS }, (_, i) => mark(i + SLOTS, i, INNER)),
]

const minutes = Array.from({ length: SLOTS }, (_, i) => mark(i * STEP, i, OUTER))

const marks = $derived(picking === "hour" ? hours : minutes)

const selected = $derived(picking === "hour" ? hour : minute)

const choose = (next: number) => {
  if (picking === "hour") {
    onchange(`${pad(next)}:${pad(minute)}`)
    picking = "minute"

    return
  }

  onchange(`${pad(hour)}:${pad(next)}`)
  open = false
}
</script>

<Popover {label} placement="bottom-start" bind:open>
  {#snippet trigger(p)}
    <button
      {...p}
      type="button"
      aria-label={label}
      class="min-w-0 grow cursor-pointer text-start tabular-nums"
    >
      {value}
    </button>
  {/snippet}
  {#if open}
    <div class="flex flex-col items-center gap-2 p-2">
      <div class="join">
        <button
          type="button"
          class={[
            "btn btn-ghost btn-sm join-item tabular-nums",
            picking === "hour" && "bg-primary/8 text-primary",
          ]}
          aria-label={m.panel_hour()}
          aria-pressed={picking === "hour"}
          onclick={() => (picking = "hour")}
        >
          {pad(hour)}
        </button>
        <button
          type="button"
          class={[
            "btn btn-ghost btn-sm join-item tabular-nums",
            picking === "minute" && "bg-primary/8 text-primary",
          ]}
          aria-label={m.panel_minute()}
          aria-pressed={picking === "minute"}
          onclick={() => (picking = "minute")}
        >
          {pad(minute)}
        </button>
      </div>
      <div
        class="relative size-56 rounded-full bg-base-content/5"
        role="listbox"
        aria-label={picking === "hour" ? m.panel_hour() : m.panel_minute()}
      >
        <span class="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-primary"></span>
        {#each marks as item (item.value)}
          <button
            type="button"
            role="option"
            aria-selected={item.value === selected}
            class={[
              "absolute grid size-8 -translate-1/2 cursor-pointer place-items-center rounded-full",
              "text-sm tabular-nums transition-colors duration-120",
              item.value === selected
                ? "bg-primary font-medium text-primary-content"
                : item.value >= SLOTS && picking === "hour"
                  ? "text-xs text-base-content/55 hover:bg-base-content/8"
                  : "hover:bg-base-content/8",
            ]}
            style:left={item.left}
            style:top={item.top}
            onclick={() => choose(item.value)}
          >
            {item.text}
          </button>
        {/each}
      </div>
    </div>
  {/if}
</Popover>

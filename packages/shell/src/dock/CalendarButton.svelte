<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import EmptyState from "@atrix/ui/EmptyState.svelte"
  import Popover, { type Placement } from "@atrix/ui/Popover.svelte"
  import { listen } from "@tauri-apps/api/event"
  import * as native from "#lib/native/index.js"
  import CalendarPanel from "#lib/panel/CalendarPanel.svelte"
  import type { ClockAlign } from "#lib/settings/index.ts"
  import Clock from "./Clock.svelte"
  import { bubble, bubbleWide } from "./popovers"

  type Props = {
    clock24h: boolean
    showSeconds: boolean
    align: ClockAlign
    compact: boolean
    placement: Placement
    startFull: boolean
  }

  let { clock24h, showSeconds, align, compact, placement, startFull }: Props = $props()

  let open = $state(false)

  $effect(() => {
    native.dockKeyboard(open).catch(() => undefined)
  })

  $effect(() => {
    const stop = listen<boolean | null>("dock-calendar", e => {
      open = e.payload ?? !open
    })

    return () => {
      stop.then(f => f()).catch(() => undefined)
    }
  })
</script>

<Popover
  class={[bubble(placement), "-me-7 max-h-none! p-2!"]}
  label={m.dock_calendar()}
  placement={bubbleWide(placement)}
  bind:open
>
  {#snippet trigger(p)}
    <Clock {clock24h} {showSeconds} {align} {compact} active={open} trigger={p} />
  {/snippet}

  <svelte:boundary>
    <CalendarPanel {open} {startFull} onclose={() => (open = false)} />

    {#snippet failed(_error, reset)}
      <EmptyState icon="lucide:calendar-x" text={m.calendar_failed()}>
        <button type="button" class="btn btn-sm" onclick={reset}>{m.calendar_reload()}</button>
      </EmptyState>
    {/snippet}
  </svelte:boundary>
</Popover>

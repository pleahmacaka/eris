<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import Popover, { type Placement } from "@atrix/ui/Popover.svelte"
  import Icon from "@iconify/svelte"
  import NoticesPanel from "#lib/panel/NoticesPanel.svelte"
  import { barFill, bubble, bubbleTrigger, bubbleWide } from "./popovers"
  import type { TrayStatus } from "./tray/status.svelte"

  let {
    status,
    compact,
    placement,
  }: { status: TrayStatus; compact: boolean; placement: Placement } = $props()

  let open = $state(false)

  $effect(() => {
    if (open) {
      status.unseen = 0
    }
  })
</script>

<Popover
  class={[bubble(placement), "-me-7 max-h-none! p-2!"]}
  label={m.dock_notifications()}
  placement={bubbleWide(placement)}
  bind:open
>
  {#snippet trigger(p)}
    <button
      {...p}
      type="button"
      class={[
        "btn btn-ghost btn-square relative",
        compact ? "btn-xs" : "btn-sm",
        barFill(compact),
        bubbleTrigger(open),
      ]}
      title={m.dock_notifications()}
      aria-label={m.dock_open_notifications()}
    >
      <Icon icon={status.unseen > 0 ? "lucide:bell-dot" : "lucide:bell"} class="size-4" />

      {#if status.unseen > 0}
        <span
          class={["badge badge-primary badge-xs absolute -top-1 -right-1 px-1", "tabular-nums"]}
          aria-hidden="true"
        >
          {Math.min(status.unseen, 99)}
        </span>
      {/if}
    </button>
  {/snippet}

  <NoticesPanel {open} onclose={() => (open = false)} />
</Popover>

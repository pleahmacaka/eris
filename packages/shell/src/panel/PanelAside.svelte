<script lang="ts">
import ScopeDialog from "@atrix/calendar/ScopeDialog.svelte"
import { fade } from "svelte/transition"
import DayPane from "./DayPane.svelte"
import EventDetail from "./EventDetail.svelte"
import type { Panel } from "./panel.svelte.ts"

const SWAP = { duration: 120 }

let { panel }: { panel: Panel } = $props()

const pane = $derived(panel.detailOpen ? panel.detailKey : "day")
</script>

<aside
  class={[
    "relative flex min-h-0 w-full flex-col overflow-hidden",
    "rounded-box bg-base-content/5",
  ]}
>
  {#key pane}
    <div class="absolute inset-0 flex flex-col" transition:fade={SWAP}>
      {#if panel.detailOpen}
        <EventDetail {panel} />
      {:else}
        <DayPane {panel} />
      {/if}
    </div>
  {/key}

  {#if panel.asking}
    <ScopeDialog
      mode={panel.asking.mode}
      scoped={panel.asking.scoped}
      inline
      choose={panel.asking.answer}
    />
  {/if}
</aside>

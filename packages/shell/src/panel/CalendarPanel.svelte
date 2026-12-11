<script lang="ts">
import { watchScreenShare } from "@eris/core/share.ts"
import { untrack } from "svelte"
import CompactPanel from "./CompactPanel.svelte"
import MonthGrid from "./MonthGrid.svelte"
import PanelAside from "./PanelAside.svelte"
import PanelHeader from "./PanelHeader.svelte"
import { Panel } from "./panel.svelte.ts"

let {
  open,
  startFull,
  onclose,
}: { open: boolean; startFull: boolean; onclose: () => void } = $props()

const CLOCK_MS = 60_000

const panel = new Panel()

let expanded = $state(untrack(() => startFull))

let keepDraft = false

let wasOpen = false

const collapse = () => {
  panel.close()
  expanded = false
}

const shown = () => {
  if (keepDraft) {
    panel.now = new Date()
  } else {
    panel.reset()
  }
}

const hidden = () => {
  keepDraft = panel.drafting

  if (!keepDraft) {
    panel.revealedDays = []
    panel.close()
    expanded = startFull
  }
}

// a layered escape steps back one level instead of letting the popover close outright
const keydown = (e: KeyboardEvent) => {
  if (!open || e.key !== "Escape" || e.target instanceof HTMLSelectElement) {
    return
  }

  if (panel.asking) {
    panel.asking.answer(null)
  } else if (panel.detailOpen) {
    panel.close()
  } else if (expanded && !startFull) {
    collapse()
  } else {
    return
  }

  e.preventDefault()
}

$effect(() => {
  if (open !== wasOpen) {
    wasOpen = open
    untrack(open ? shown : hidden)
  }
})

$effect(() => {
  const clock = setInterval(() => {
    panel.now = new Date()
  }, CLOCK_MS)

  const stopShare = watchScreenShare(sharing => {
    panel.sharing = sharing

    if (!sharing) {
      panel.revealedDays = []
    }
  })

  return () => {
    clearInterval(clock)
    stopShare.then(f => f())
  }
})
</script>

<svelte:window onkeydown={keydown} />

<div class="select-none" inert={!panel.ready}>
  {#if expanded}
    <div class={["flex h-152 w-225 max-w-screen gap-2", !panel.ready && "opacity-60"]}>
      <main
        class="flex min-w-0 flex-1 flex-col rounded-box bg-base-content/5"
      >
        <PanelHeader {panel} {collapse} hide={onclose} />
        <div class="flex min-h-0 flex-1 flex-col px-2 pb-2">
          <MonthGrid {panel} />
        </div>
      </main>
      <div class="flex w-88 shrink-0">
        <PanelAside {panel} />
      </div>
    </div>
  {:else}
    <CompactPanel {panel} onexpand={() => (expanded = true)} />
  {/if}
</div>

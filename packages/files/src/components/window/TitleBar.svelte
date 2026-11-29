<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import { emit, listen } from "@tauri-apps/api/event"
import { cursorPosition, getCurrentWindow } from "@tauri-apps/api/window"
import { track } from "../../pointer"
import type { Explorer } from "../../store/explorer.svelte"
import ItemIcon from "../items/ItemIcon.svelte"
import WindowControls from "../kit/WindowControls.svelte"

type TabHover = { from: string; active: boolean }

type TabDrop = { from: string; location: string }

const DRAG_SLOP = 6

const CLAIM_WAIT = 300

let { explorer }: { explorer: Explorer } = $props()

const current = getCurrentWindow()

let bar = $state<HTMLElement>()

let strip = $state<HTMLElement>()

let dragging = $state<number | null>(null)

let slot = $state<number | null>(null)

let visiting = false

const marked = $derived(
  slot !== null &&
    (dragging === null || (slot !== dragging && slot !== dragging + 1))
    ? slot
    : null,
)

const slotAt = (x: number) => {
  const tabs = [...(strip?.querySelectorAll<HTMLElement>("[role=tab]") ?? [])]
  const index = tabs.findIndex(tab => {
    const box = tab.getBoundingClientRect()

    return x < box.left + box.width / 2
  })

  return index < 0 ? tabs.length : index
}

const outside = (e: PointerEvent) =>
  e.clientX < 0 ||
  e.clientY < 0 ||
  e.clientX > window.innerWidth ||
  e.clientY > window.innerHeight

const cursorSlot = async () => {
  const [cursor, inner, scale] = await Promise.all([
    cursorPosition(),
    current.innerPosition(),
    current.scaleFactor(),
  ])
  const x = (cursor.x - inner.x) / scale
  const y = (cursor.y - inner.y) / scale
  const box = bar?.getBoundingClientRect()

  if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom) {
    return null
  }

  return slotAt(x)
}

let hoverQueued = false

const hover = (active: boolean) => {
  if (!active) {
    emit("files-tab-hover", { from: current.label, active }).catch(
      () => undefined,
    )

    return
  }

  if (hoverQueued) {
    return
  }

  hoverQueued = true
  requestAnimationFrame(() => {
    hoverQueued = false
    emit("files-tab-hover", { from: current.label, active }).catch(
      () => undefined,
    )
  })
}

const handOff = async (index: number) => {
  const tab = explorer.tabs[index]
  let claim: (moved: boolean) => void = () => undefined
  const taken = new Promise<boolean>(resolve => {
    claim = resolve
    setTimeout(resolve, CLAIM_WAIT, false)
  })
  const unlisten = await listen<{ from: string }>("files-tab-taken", e => {
    if (e.payload.from === current.label) {
      claim(true)
    }
  })

  await emit("files-tab-drop", { from: current.label, location: tab.location })

  const moved = await taken

  unlisten()

  if (!moved && explorer.tabs.length > 1) {
    explorer.openWindow(tab.location)
  }

  if (moved || explorer.tabs.length > 1) {
    explorer.close(explorer.tabs.indexOf(tab))
  }
}

const press = (index: number) => (e: PointerEvent) => {
  const onButton =
    e.target instanceof Element && e.target.closest("button") !== null

  if (e.button !== 0 || onButton) {
    return
  }

  let away = false

  track(
    e,
    next => {
      const still =
        Math.abs(next.clientX - e.clientX) < DRAG_SLOP &&
        Math.abs(next.clientY - e.clientY) < DRAG_SLOP

      if (dragging === null && still) {
        return
      }

      const left = outside(next)

      dragging = index
      slot = left ? null : slotAt(next.clientX)

      if (left || away) {
        hover(left)
      }

      away = left
    },
    () => {
      if (dragging === null) {
        return
      }

      const target = slot

      dragging = null
      slot = null

      if (away) {
        handOff(index)
      } else if (target !== null) {
        explorer.moveTab(index, target > index ? target - 1 : target)
      }
    },
  )
}

$effect(() => {
  const stops = [
    listen<TabHover>("files-tab-hover", async e => {
      if (e.payload.from === current.label) {
        return
      }

      visiting = e.payload.active

      const next = visiting ? await cursorSlot() : null

      slot = visiting ? next : null
    }),
    listen<TabDrop>("files-tab-drop", async e => {
      if (e.payload.from === current.label) {
        return
      }

      visiting = false
      slot = null

      const target = await cursorSlot()

      if (target === null) {
        return
      }

      explorer.adoptTab(e.payload.location, target)
      current.setFocus().catch(() => undefined)
      await emit("files-tab-taken", { from: e.payload.from })
    }),
  ]

  return () => {
    for (const stop of stops) {
      stop.then(unlisten => unlisten())
    }
  }
})
</script>

{#snippet marker(end: boolean)}
  <div
    class={[
      "pointer-events-none absolute inset-y-1 w-0.5 rounded-full bg-primary",
      end ? "-right-0.5" : "-left-0.5",
    ]}
  ></div>
{/snippet}

<header
  bind:this={bar}
  data-tauri-drag-region
  class="flex h-10 shrink-0 items-stretch bg-base-300/60 select-none"
>
  <div
    bind:this={strip}
    role="tablist"
    aria-label={m.files_tabs_list()}
    class="flex min-w-0 items-end gap-0.5 overflow-hidden pt-1.5 pl-2"
  >
    {#each explorer.tabs as tab, index (tab.id)}
      {@const active = index === explorer.active}

      <div
        role="tab"
        tabindex={active ? 0 : -1}
        aria-selected={active}
        title={explorer.title(tab)}
        class={[
          "group relative flex h-full w-60 min-w-24 cursor-pointer items-center gap-2",
          "rounded-t-field px-3 text-sm transition-colors",
          active
            ? "bg-base-100 text-base-content"
            : "text-base-content/70 hover:bg-base-content/5",
          dragging === index && "opacity-60",
        ]}
        onclick={() => (explorer.active = index)}
        onauxclick={e => e.button === 1 && explorer.close(index)}
        onpointerdown={press(index)}
        onkeydown={e => {
          if (e.key === "Enter" || e.key === " ") {
            explorer.active = index
          }
        }}
      >
        {#if marked === index}
          {@render marker(false)}
        {/if}

        <ItemIcon source={tab.location} rem={1} class="size-4 shrink-0" />

        <span class="min-w-0 grow truncate">{explorer.title(tab)}</span>

        <button
          type="button"
          class={[
            "btn btn-ghost btn-square btn-xs shrink-0",
            !active &&
              "opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100",
          ]}
          aria-label={m.files_tabs_close()}
          onclick={e => {
            e.stopPropagation()
            explorer.close(index)
          }}
        >
          <Icon icon="lucide:x" class="size-3.5" />
        </button>

        {#if marked === explorer.tabs.length && index === explorer.tabs.length - 1}
          {@render marker(true)}
        {/if}
      </div>
    {/each}
  </div>

  <div class="flex items-center px-1 pt-1.5">
    <button
      type="button"
      class={[
        "grid size-7 cursor-pointer place-items-center rounded-field",
        "text-base-content/70 transition-colors",
        "hover:bg-base-content/5 hover:text-base-content",
      ]}
      aria-label={m.files_tabs_new()}
      title={m.files_tabs_new()}
      onclick={() => explorer.newTab()}
    >
      <Icon icon="lucide:plus" class="size-4" />
    </button>
  </div>

  <div data-tauri-drag-region class="grow"></div>

  <WindowControls />
</header>

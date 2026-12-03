<script lang="ts">
import { hasTimeline, type Turn } from "@atrix/host/chat/session.ts"
import { m } from "@atrix/i18n/messages.js"
import { tick, untrack } from "svelte"

let { scroller, turns, reveal }: {
  scroller?: HTMLElement
  turns: Turn[]
  reveal?: (id: string) => unknown
} = $props()

let active = $state<string | null>(null)

const ids = $derived(turns.map(t => t.id).join("\n"))

let elements = new Map<string, HTMLElement | null>()

const elementOf = (id: string) => elements.get(id)

const track = () => {
  if (!scroller) {
    return
  }

  const line = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.3

  // turns stack top to bottom, so the newest one above the line is the active turn
  for (let i = turns.length - 1; i >= 0; i--) {
    const element = elementOf(turns[i].id)

    if (element && element.getBoundingClientRect().top <= line) {
      active = turns[i].id

      return
    }
  }

  active = turns[0]?.id ?? null
}

$effect(() => {
  const node = scroller
  void ids

  if (!node) {
    return
  }

  elements = new Map(
    untrack(() => turns).map(t => {
      const element = node.querySelector<HTMLElement>(
        `[data-turn="${CSS.escape(t.id)}"]`,
      )

      return [t.id, element]
    }),
  )

  let frame = 0

  const onScroll = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(track)
  }

  untrack(track)
  node.addEventListener("scroll", onScroll, { passive: true })

  return () => {
    cancelAnimationFrame(frame)
    node.removeEventListener("scroll", onScroll)
  }
})

const jump = async (id: string) => {
  let element = elementOf(id)

  if (!element) {
    reveal?.(id)
    await tick()

    element = scroller?.querySelector<HTMLElement>(
      `[data-turn="${CSS.escape(id)}"]`,
    )

    if (element) {
      elements.set(id, element)
    }
  }

  element?.scrollIntoView({ behavior: "smooth", block: "start" })
}
</script>

{#if hasTimeline(turns)}
  <nav
    class={[
      "pointer-fine:@2xl:grid absolute inset-y-6 right-4 z-10 hidden w-8 content-center",
    ]}
    style:grid-template-rows="repeat({turns.length}, minmax(0, 0.75rem))"
    aria-label={m.chat_timeline()}
  >
    {#each turns as turn (turn.id)}
      <div class="group/tick relative flex items-center justify-end">
        <button
          type="button"
          class="flex h-full w-full cursor-pointer items-center justify-end"
          aria-label={turn.prompt}
          aria-current={active === turn.id ? "true" : undefined}
          onclick={() => jump(turn.id)}
        >
          <span
            class={[
              "h-0.5 rounded-full transition-[width,background-color] duration-140",
              active === turn.id
                ? "w-5 bg-base-content"
                : "w-3 bg-base-content/30 group-hover/tick:w-5 group-hover/tick:bg-base-content/70",
            ]}
          ></span>
        </button>
        <div
          class={[
            "popover-box pointer-events-none absolute top-1/2 right-full me-2 hidden w-72",
            "-translate-y-1/2 flex-col gap-1 p-3 break-keep group-hover/tick:flex",
          ]}
        >
          <p class="truncate text-sm font-semibold">{turn.prompt}</p>
          {#if turn.reply}
            <p class="line-clamp-3 text-sm text-base-content/65">{turn.reply}</p>
          {/if}
        </div>
      </div>
    {/each}
  </nav>
{/if}
<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import { onDestroy } from "svelte"
import { rootRem } from "../../pointer"
import { isAction, isGroup, type MenuAction, type MenuItem } from "./menu"

type Props = {
  items: MenuItem[]
  open: boolean
  x?: number
  y?: number
  placement?: "up" | "down"
  align?: "start" | "end"
  bottom?: number
  width?: number
  dense?: boolean
  label?: string
  anchor?: Element
  onclose?: () => void
}

let {
  items,
  open = $bindable(),
  x,
  y,
  placement = "up",
  align = "start",
  bottom,
  width = 224,
  dense = false,
  label,
  anchor,
  onclose,
}: Props = $props()

const EDGE = 6

let list = $state<HTMLElement>()

let cursor = $state(-1)

let left = $state(0)

let top = $state(0)

let viewportWidth = $state(0)

let viewportHeight = $state(0)

let flip = $state(false)

const floating = $derived(
  x !== undefined && (y !== undefined || bottom !== undefined),
)

const close = () => {
  open = false
  cursor = -1
  onclose?.()
}

const run = (item: MenuItem) => {
  if (!isAction(item) || item.disabled) {
    return
  }

  close()
  Promise.resolve(item.action()).catch(() => undefined)
}

const step = (delta: number) => {
  const enabled = items.flatMap((item, index) =>
    isAction(item) && !item.disabled ? [index] : [],
  )

  if (enabled.length === 0) {
    return
  }

  const at = enabled.indexOf(cursor)

  if (at === -1) {
    cursor =
      delta > 0
        ? (enabled.find(i => i > cursor) ?? enabled[0])
        : (enabled.findLast(i => i < cursor) ?? enabled[enabled.length - 1])

    return
  }

  cursor = enabled[(at + delta + enabled.length) % enabled.length]
}

const onkeydown = (e: KeyboardEvent) => {
  if (!open) {
    return
  }

  if (e.key === "Escape") {
    e.preventDefault()

    return close()
  }

  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault()

    return step(e.key === "ArrowDown" ? 1 : -1)
  }

  if (e.key === "Enter" && items[cursor] !== undefined) {
    e.preventDefault()
    run(items[cursor])
  }
}

const onmousedown = (e: MouseEvent) => {
  const target = e.target

  if (
    open &&
    list &&
    target instanceof Node &&
    !list.contains(target) &&
    !anchor?.contains(target)
  ) {
    close()
  }
}

onDestroy(() => {
  if (open) {
    onclose?.()
  }
})

$effect(() => {
  window.addEventListener("blur", close)

  return () => window.removeEventListener("blur", close)
})

$effect(() => {
  if (!open || !list) {
    return
  }

  if (floating) {
    const box = list.getBoundingClientRect()

    left = Math.min(Math.max(EDGE, x ?? 0), viewportWidth - box.width - EDGE)

    if (bottom !== undefined) {
      top = Math.max(EDGE, viewportHeight - bottom - box.height)
    } else {
      const above = (y ?? 0) - box.height
      const below = y ?? 0

      top =
        placement === "up" && above >= EDGE
          ? above
          : Math.min(below, viewportHeight - box.height - EDGE)
    }
  }

  flip = left + list.getBoundingClientRect().width * 2 > viewportWidth - EDGE
})
</script>

<svelte:window
  {onkeydown}
  {onmousedown}
  bind:innerWidth={viewportWidth}
  bind:innerHeight={viewportHeight}
/>

{#if open}
  <div
    bind:this={list}
    role="menu"
    aria-label={label ?? m.files_kit_menu()}
    class={[
      "menu card-surface z-50",
      dense ? "w-max max-w-96 min-w-36 gap-0 p-1" : "gap-0.5 p-2",
      floating
        ? "fixed"
        : placement === "up"
          ? "absolute bottom-full mb-2"
          : "absolute top-full mt-2",
      !floating && (align === "end" ? "right-0" : "left-0"),
    ]}
    style:width={dense ? undefined : `${width / rootRem()}rem`}
    style:left={floating ? `${left / rootRem()}rem` : undefined}
    style:top={floating ? `${top / rootRem()}rem` : undefined}
  >
    {#snippet action(item: MenuAction, active: boolean, onhover: () => void)}
      <li role="none" class={[item.disabled && "menu-disabled"]}>
        <button
          role="menuitem"
          type="button"
          class={[
            "rounded-field text-sm",
            dense ? "min-h-7 gap-2 px-2.5 py-1" : "min-h-9 gap-2.5 px-3 py-2",
            active && !item.disabled && "menu-active",
          ]}
          disabled={item.disabled}
          tabindex="-1"
          onmousemove={onhover}
          onclick={() => run(item)}
        >
          {#if item.icon}
            <Icon
              icon={item.icon}
              class={[
                dense ? "size-3.5" : "size-4",
                "shrink-0 text-base-content/60",
              ]}
            />
          {/if}

          <span class="truncate">{item.label}</span>

          {#if item.hint}
            <span
              class={[
                "ml-auto shrink-0 text-xs text-base-content/40",
                dense && "pl-6",
              ]}
            >
              {item.hint}
            </span>
          {/if}
        </button>
      </li>
    {/snippet}

    {#snippet separator()}
      <li role="none" class={["menu-title mx-1 p-0", dense ? "my-1" : "my-1.5"]}>
        <hr class="border-base-content/10" />
      </li>
    {/snippet}

    <ul role="none" class="contents">
      {#each items as item, index (index)}
        {#if item === "separator"}
          {@render separator()}
        {:else if isGroup(item)}
          {@const empty = !item.items.some(i => isAction(i) && !i.disabled)}

          <li
            role="none"
            class={["group/sub relative", empty && "menu-disabled"]}
          >
            <button
              role="menuitem"
              type="button"
              aria-haspopup="menu"
              class={[
                "rounded-field text-sm",
                dense ? "min-h-7 gap-2 px-2.5 py-1" : "min-h-9 gap-2.5 px-3 py-2",
              ]}
              disabled={empty}
              tabindex="-1"
              onmousemove={() => {
                cursor = index
              }}
            >
              {#if item.icon}
                <Icon
                  icon={item.icon}
                  class={[
                    dense ? "size-3.5" : "size-4",
                    "shrink-0 text-base-content/60",
                  ]}
                />
              {/if}

              <span class="truncate">{item.label}</span>

              <Icon
                icon="lucide:chevron-right"
                class="ml-auto size-3.5 shrink-0 text-base-content/40"
              />
            </button>

            {#if !empty}
              <div
                role="menu"
                aria-label={item.label}
                class="contents cursor-auto text-inherit"
              >
                <ul
                  role="none"
                  class={[
                    "menu card-surface absolute top-0 z-50 ms-0 hidden w-max min-w-48",
                    "flex-col ps-0 before:hidden group-hover/sub:flex",
                    dense ? "gap-0 p-1" : "gap-0.5 p-2",
                    flip ? "right-full" : "left-full",
                  ]}
                >
                  {#each item.items as child, at (at)}
                    {#if child === "separator"}
                      {@render separator()}
                    {:else if isAction(child)}
                      {@render action(child, false, () => undefined)}
                    {/if}
                  {/each}
                </ul>
              </div>
            {/if}
          </li>
        {:else}
          {@render action(item, index === cursor, () => {
            cursor = index
          })}
        {/if}
      {/each}
    </ul>
  </div>
{/if}

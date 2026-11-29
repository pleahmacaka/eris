<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { contextMenu } from "@atrix/ui/contextMenu.svelte.ts"
  import type { Placement } from "@atrix/ui/Popover.svelte"
  import Icon from "@iconify/svelte"
  import type { Editor } from "#lib/edit/editor.svelte.ts"
  import { LABELS } from "#lib/edit/labels.ts"
  import type { ShellGroup, ShellItem, ShellItemKind, ShellZoneId } from "#lib/settings/index.ts"
  import BarItem from "./BarItem.svelte"
  import type { DockLayout } from "./layout.svelte"
  import { rem } from "./rem.svelte"
  import { itemMenu } from "./tray/menus"
  import type { TrayStatus } from "./tray/status.svelte"
  import { type BarId, removable } from "./zones"

  type Props = {
    items: ShellItem[]
    layout: DockLayout
    status: TrayStatus
    compact: boolean
    placement: Placement
    editor?: Editor
    bar: BarId
    zone: ShellZoneId
    group: ShellGroup
    at: number
  }

  let {
    items,
    layout,
    status,
    compact,
    placement,
    editor,
    bar,
    zone,
    group,
    at,
  }: Props = $props()

  const MENU_GRACE = 600

  let width = $state(0)
  let graced: typeof contextMenu.current = null
  let graceTimer: ReturnType<typeof setTimeout> | undefined

  const island = $derived(layout.islands)

  const hint = $derived.by(() => {
    const hint = editor?.hint

    return hint && hint !== "palette" && "group" in hint && hint.bar === bar && hint.zone === zone && hint.group === at
      ? hint
      : null
  })

  const menu = (e: MouseEvent) => {
    if (editor) {
      e.preventDefault()

      return
    }

    const owner =
      e.target instanceof Element ? e.target.closest<HTMLElement>("[data-kind]") : null
    const kind = owner?.dataset.kind as ShellItemKind | undefined

    if (kind) {
      contextMenu.show(e, itemMenu(kind, status.info.volume, status.toggleMute))
      graced = kind === "settings" ? contextMenu.current : null
    }
  }

  const closeSoon = () => {
    if (!graced || contextMenu.current !== graced) {
      return
    }

    clearTimeout(graceTimer)
    graceTimer = setTimeout(() => {
      if (contextMenu.current === graced) {
        contextMenu.close()
      }
    }, MENU_GRACE)
  }

  const lineSide = (item: ShellItem) => {
    if (!hint) {
      return null
    }

    const index = group.items.indexOf(item)

    if (hint.index === index) {
      return "before"
    }

    return item === items.at(-1) && hint.index > index ? "after" : null
  }

  const start = (e: DragEvent, item: ShellItem) => {
    if (!editor) {
      return
    }

    e.dataTransfer?.setData("text/plain", item.kind)

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move"
    }

    editor.drag = { entry: item, palette: false }
  }

  const end = () => {
    if (editor) {
      editor.drag = null
      editor.hint = null
    }
  }

  $effect(() => () => clearTimeout(graceTimer))
</script>

<svelte:document onmouseleave={closeSoon} onmouseenter={() => clearTimeout(graceTimer)} />

<fieldset
  data-group={at}
  class={[
    "flex h-full items-center",
    island && "dock-edge rounded-box border border-base-300 bg-base-100 px-1",
    width === 0 && !editor && "invisible absolute",
    editor && "rounded-field border border-dashed border-primary/40 px-0.5",
  ]}
  style:height={island ? rem(layout.contentHeight) : undefined}
  oncontextmenu={menu}
>
  <svelte:element
    this={editor ? "ul" : "div"}
    class="flex h-full items-center gap-0.5"
    bind:clientWidth={width}
  >
    {#each items as item (item.id)}
      {#if editor}
        {@const side = lineSide(item)}
        {@const label = LABELS[item.kind]()}

        <li
          class={[
            "group/edit relative flex h-full cursor-grab items-center rounded-field",
            "transition-colors duration-140 hover:bg-primary/8 active:cursor-grabbing",
            editor.drag?.entry.id === item.id && !editor.drag.palette && "opacity-30",
          ]}
          data-index={group.items.indexOf(item)}
          draggable="true"
          aria-label={label}
          title={label}
          ondragstart={e => start(e, item)}
          ondragend={end}
        >
          {#if side}
            <span
              class={[
                "pointer-events-none absolute inset-y-1 z-10 w-0.5 rounded-full bg-primary",
                side === "before" ? "-left-0.5" : "-right-0.5",
              ]}
            ></span>
          {/if}

          <div class="pointer-events-none flex h-full items-center" inert>
            <BarItem {item} {layout} {status} {compact} {placement} />
          </div>

          {#if removable(item.kind)}
            <button
              type="button"
              class={[
                "absolute -top-1 -right-1 z-20 hidden size-4 cursor-pointer items-center justify-center",
                "rounded-full bg-base-300 text-base-content group-hover/edit:flex hover:bg-error hover:text-error-content",
              ]}
              aria-label={item.kind === "separator" ? m.common_delete() : m.dock_hide()}
              title={item.kind === "separator" ? m.common_delete() : m.dock_hide()}
              onclick={() => editor.hide(item)}
            >
              <Icon icon="lucide:x" class="size-2.5" />
            </button>
          {/if}
        </li>
      {:else}
        <BarItem {item} {layout} {status} {compact} {placement} />
      {/if}
    {/each}
  </svelte:element>
</fieldset>

<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager"
import ContextMenu from "./ContextMenu.svelte"
import {
  closeContextMenu,
  contextMenu,
  openContextMenu,
} from "./context.svelte"
import type { MenuItem } from "./menu"

let { dense = false }: { dense?: boolean } = $props()

type Field = HTMLInputElement | HTMLTextAreaElement

const editable = (el: EventTarget | null): Field | null => {
  if (el instanceof HTMLTextAreaElement) {
    return el
  }

  if (el instanceof HTMLInputElement && !el.readOnly && el.type !== "range") {
    return el
  }

  return null
}

const selectionOf = (field: Field) =>
  field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)

const replaceSelection = (field: Field, text: string) => {
  const start = field.selectionStart ?? field.value.length
  const end = field.selectionEnd ?? field.value.length

  field.setRangeText(text, start, end, "end")
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

const fieldMenu = (field: Field): MenuItem[] => {
  const selected = selectionOf(field)

  return [
    {
      label: m.menu_cut(),
      icon: "lucide:scissors",
      disabled: !selected,
      action: async () => {
        await writeText(selected)
        replaceSelection(field, "")
      },
    },
    {
      label: m.menu_copy(),
      icon: "lucide:copy",
      disabled: !selected,
      action: () => writeText(selected),
    },
    {
      label: m.menu_paste(),
      icon: "lucide:clipboard",
      action: async () => {
        const text = await readText()

        field.focus()
        replaceSelection(field, text ?? "")
      },
    },
    "separator",
    {
      label: m.menu_select_all(),
      icon: "lucide:text-cursor-input",
      disabled: !field.value,
      action: () => {
        field.focus()
        field.select()
      },
    },
  ]
}

const oncontextmenu = (e: MouseEvent) => {
  e.preventDefault()

  if (contextMenu.request) {
    return
  }

  const field = editable(e.target)

  if (!field) {
    return
  }

  field.focus()

  openContextMenu({
    items: fieldMenu(field),
    x: e.clientX,
    y: e.clientY,
    placement: "down",
  })
}

let open = $state(false)

$effect(() => {
  open = contextMenu.request !== null
})
</script>

<svelte:document {oncontextmenu} />

{#if contextMenu.request}
  <ContextMenu
    bind:open
    items={contextMenu.request.items}
    x={contextMenu.request.x}
    y={contextMenu.request.y}
    placement={contextMenu.request.placement ?? "down"}
    anchor={contextMenu.request.anchor}
    {dense}
    onclose={closeContextMenu}
  />
{/if}

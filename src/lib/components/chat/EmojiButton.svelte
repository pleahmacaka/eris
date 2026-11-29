<script lang="ts">
import Icon from "@iconify/svelte"
import type { EmojiClickEvent } from "emoji-picker-element/shared"
import { tooltip } from "#lib/attachments/tooltip.js"
import { emojiPickerOptions } from "#lib/i18n/emoji/picker.js"
import { i18n } from "#lib/i18n/i18n.svelte.js"

type Props = { disabled?: boolean; onpick: (emoji: string) => void }

const GAP_PX = 8

let { disabled = false, onpick }: Props = $props()

let button = $state<HTMLButtonElement>()
let panel = $state<HTMLDivElement>()
let open = $state(false)
let loadedLocale: string | null = null

const close = () => {
  if (panel?.matches(":popover-open")) {
    panel.hidePopover()
  }
}

const load = async (node: HTMLDivElement) => {
  if (loadedLocale === i18n.locale) {
    return
  }

  loadedLocale = i18n.locale

  const [{ Picker }, options] = await Promise.all([
    import("emoji-picker-element"),
    emojiPickerOptions(i18n.locale),
  ])
  const picker = new Picker(options)

  picker.addEventListener("emoji-click", (event: EmojiClickEvent) => {
    if (event.detail.unicode) {
      onpick(event.detail.unicode)
    }

    close()
  })
  node.replaceChildren(picker)
}

const place = (node: HTMLDivElement) => {
  if (!button) {
    return
  }

  const box = button.getBoundingClientRect()
  const left = Math.max(
    GAP_PX,
    Math.min(
      box.right - node.offsetWidth,
      innerWidth - node.offsetWidth - GAP_PX,
    ),
  )
  const top = Math.max(GAP_PX, box.top - node.offsetHeight - GAP_PX)

  node.style.translate = `${left}px ${top}px`
}

const toggled = (event: ToggleEvent & { currentTarget: HTMLDivElement }) => {
  open = event.newState === "open"

  if (open) {
    const node = event.currentTarget

    place(node)
    void load(node).then(() => place(node))
  }
}

const leave = (event: FocusEvent & { currentTarget: HTMLDivElement }) => {
  const next = event.relatedTarget

  if (
    next instanceof Node &&
    (event.currentTarget.contains(next) || button?.contains(next))
  ) {
    return
  }

  close()
}
</script>

<svelte:window
  onblur={close}
  onkeydown={event => {
    if (event.key === "Escape") {
      close()
    }
  }}
/>

<button
  bind:this={button}
  type="button"
  class={["btn btn-ghost btn-circle btn-sm", open && "text-primary"]}
  aria-label={i18n.t("chat.composer.emoji")}
  aria-expanded={open}
  popovertarget="composer-emoji"
  {@attach tooltip(i18n.t("chat.composer.emoji"))}
  {disabled}
>
  <Icon icon="lucide:smile-plus" class="size-5" />
</button>

<div
  bind:this={panel}
  id="composer-emoji"
  popover="auto"
  class="emoji-panel"
  ontoggle={toggled}
  onfocusout={leave}
></div>

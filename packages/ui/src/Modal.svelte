<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import type { Snippet } from "svelte"
import type { ClassValue } from "svelte/elements"

let {
  open = $bindable(false),
  label,
  backdrop = true,
  class: box,
  children,
}: {
  open?: boolean
  label: string
  backdrop?: boolean
  class?: ClassValue
  children: Snippet
} = $props()

let dialog = $state<HTMLDialogElement>()

$effect(() => {
  if (open && dialog && !dialog.open) {
    dialog.showModal()
    dialog.focus()
  } else if (!open && dialog?.open) {
    dialog.close()
  }
})
</script>

<dialog
  bind:this={dialog}
  class="modal outline-none backdrop-blur-sm"
  tabindex="-1"
  aria-label={label}
  onclose={() => {
    open = false
  }}
>
  <div class={["modal-box flex flex-col p-0", box]}>
    {#if open}
      {@render children()}
    {/if}
  </div>
  {#if backdrop}
    <form method="dialog" class="modal-backdrop">
      <button type="submit" class="cursor-pointer" aria-label={m.common_close()}></button>
    </form>
  {/if}
</dialog>

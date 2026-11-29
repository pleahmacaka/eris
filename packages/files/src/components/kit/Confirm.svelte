<script lang="ts">
import { m } from "@atrix/i18n/messages.js"

let {
  open = $bindable(false),
  title,
  body,
  action,
  cancel,
  onconfirm,
}: {
  open?: boolean
  title: string
  body: string
  action?: string
  cancel?: string
  onconfirm: () => void
} = $props()

let dialog = $state<HTMLDialogElement>()

$effect(() => {
  if (!dialog) {
    return
  }

  if (open && !dialog.open) {
    dialog.showModal()
  } else if (!open && dialog.open) {
    dialog.close()
  }
})

const confirm = () => {
  open = false
  onconfirm()
}
</script>

<dialog
  bind:this={dialog}
  class="modal"
  onclose={() => {
    open = false
  }}
>
  <div class="modal-box card-surface max-w-sm">
    <h3 class="text-base font-semibold">{title}</h3>

    <p class="mt-2 text-sm text-base-content/70">{body}</p>

    <div class="modal-action">
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        onclick={() => {
          open = false
        }}
      >
        {cancel ?? m.common_cancel()}
      </button>

      <button type="button" class="btn btn-error btn-sm" onclick={confirm}>
        {action ?? m.files_kit_confirm()}
      </button>
    </div>
  </div>

  <form method="dialog" class="modal-backdrop">
    <button type="submit">{m.common_close()}</button>
  </form>
</dialog>

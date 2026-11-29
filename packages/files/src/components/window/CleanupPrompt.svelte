<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { customCleanup, delayInstaller } from "../../store/cleanup.svelte"
  import Segmented from "../kit/Segmented.svelte"

  let dialog = $state<HTMLDialogElement>()
  let amount = $state(3)
  let unit = $state<"hours" | "days">("hours")

  const hours = $derived(unit === "days" ? amount * 24 : amount)
  const valid = $derived(Number.isFinite(amount) && amount > 0)

  $effect(() => {
    if (customCleanup.item && dialog && !dialog.open) {
      dialog.showModal()
    }
  })

  const close = () => {
    customCleanup.item = null
    dialog?.close()
  }

  const apply = (e: SubmitEvent) => {
    e.preventDefault()

    if (customCleanup.item && valid) {
      delayInstaller(customCleanup.item, hours)
    }

    close()
  }
</script>

<dialog
  bind:this={dialog}
  class="modal"
  onclose={() => (customCleanup.item = null)}
>
  <form
    class="modal-box card-surface flex max-w-sm flex-col gap-3"
    onsubmit={apply}
  >
    <h3 class="text-base font-semibold">{m.files_decor_custom_title()}</h3>

    <div class="flex items-center gap-2">
      <input
        type="number"
        min="1"
        step="1"
        class="input input-sm w-24 tabular-nums"
        aria-label={m.files_decor_custom_label()}
        bind:value={amount}
      />

      <Segmented
        bind:value={unit}
        label={m.files_decor_custom_label()}
        options={[
          { value: "hours", label: m.files_decor_hours_unit() },
          { value: "days", label: m.files_decor_days_unit() },
        ]}
      />
    </div>

    <div class="modal-action mt-0">
      <button type="button" class="btn btn-ghost btn-sm" onclick={close}>
        {m.common_cancel()}
      </button>

      <button type="submit" class="btn btn-primary btn-sm" disabled={!valid}>
        {m.files_decor_apply()}
      </button>
    </div>
  </form>

  <form method="dialog" class="modal-backdrop">
    <button type="submit">{m.common_close()}</button>
  </form>
</dialog>

<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import { type DefaultApp, defaultAppStatus, setDefaultApp } from "../../native"
import { prefs } from "../../store/prefs.svelte"
import { toast } from "../../store/toast.svelte"

let { hidden = false }: { hidden?: boolean } = $props()

let status = $state<DefaultApp | null>(null)

let busy = $state(false)

$effect(() => {
  if (!prefs.defaultNudge) {
    return
  }

  defaultAppStatus()
    .then(next => {
      status = next
    })
    .catch(() => undefined)
})

const shown = $derived(
  !hidden &&
    prefs.defaultNudge &&
    status?.supported === true &&
    !status.enabled,
)

const makeDefault = async () => {
  busy = true

  try {
    status = await setDefaultApp(true)
  } catch {
    toast(m.files_settings_default_app_unavailable(), "error")
  } finally {
    busy = false
  }
}
</script>

{#if shown}
  <div
    role="status"
    class={[
      "flex shrink-0 items-center gap-3 border-b border-base-content/10",
      "bg-primary/10 px-4 py-2 text-sm",
    ]}
  >
    <Icon icon="lucide:folder-open" class="size-4 shrink-0 text-primary" />

    <span class="min-w-0 grow truncate" title={m.files_default_nudge_text()}>
      {m.files_default_nudge_text()}
    </span>

    <button
      type="button"
      class="btn btn-primary btn-xs"
      disabled={busy}
      onclick={makeDefault}
    >
      {m.files_default_nudge_action()}
    </button>

    <button
      type="button"
      class="btn btn-ghost btn-xs"
      onclick={() => {
        prefs.defaultNudge = false
      }}
    >
      {m.files_default_nudge_dismiss()}
    </button>
  </div>
{/if}

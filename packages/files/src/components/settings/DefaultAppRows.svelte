<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { toast } from "#lib/store/toast.svelte.ts"
  import {
    type DefaultApp,
    defaultAppStatus,
    openDefaultApps,
    setDefaultApp,
  } from "../../native"
  import Row from "../kit/Row.svelte"

  let {
    handler = $bindable({ supported: false, enabled: false }),
    windows = true,
  }: { handler?: DefaultApp; windows?: boolean } = $props()

  $effect(() => {
    defaultAppStatus()
      .then(status => (handler = status))
      .catch(() => undefined)
  })

  const toggleDefault = async (toggle: HTMLInputElement) => {
    try {
      handler = await setDefaultApp(toggle.checked)
    } catch {
      toast(m.files_settings_default_app_unavailable(), "error")
    }

    toggle.checked = handler.enabled
  }
</script>

<Row
  label={m.files_settings_default_app_label()}
  tip={handler.supported
    ? m.files_settings_default_app_hint()
    : m.files_settings_default_app_unavailable()}
>
  <input
    type="checkbox"
    class="toggle toggle-primary"
    aria-label={m.files_settings_default_app_label()}
    checked={handler.enabled}
    disabled={!handler.supported}
    onchange={e => toggleDefault(e.currentTarget)}
  />
</Row>

{#if windows}
  <Row
    label={m.files_settings_windows_defaults()}
    tip={m.files_settings_windows_defaults_hint()}
  >
    <button
      type="button"
      class="btn btn-soft btn-sm"
      disabled={!handler.supported}
      onclick={() =>
        openDefaultApps().catch(() =>
          toast(m.files_settings_default_app_unavailable(), "error"),
        )}
    >
      {m.files_open()}
    </button>
  </Row>
{/if}

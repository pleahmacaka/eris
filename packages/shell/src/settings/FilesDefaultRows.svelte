<script lang="ts">
import { m } from "@eris/i18n/messages.js"
import { Attempt } from "@eris/ui/attempt.svelte.ts"
import ErrorAlert from "@eris/ui/ErrorAlert.svelte"
import SettingRow from "@eris/ui/SettingRow.svelte"
import ToggleRow from "@eris/ui/settings/ToggleRow.svelte"
import {
  type FilesDefault,
  filesDefault,
  openFilesDefaults,
} from "#lib/native/files.ts"

let files = $state<FilesDefault | null>(null)

const changing = new Attempt()

$effect(() => {
  filesDefault()
    .then(status => {
      files = status
    })
    .catch(() => {
      files = null
    })
})

const toggle = (enable: boolean) =>
  changing.run(async () => {
    files = await filesDefault(enable).catch(() => {
      throw new Error(m.desktop_files_default_failed())
    })
  })
</script>

{#if files?.supported}
  <ToggleRow
    title={m.desktop_files_default()}
    tip={m.desktop_files_default_tip()}
    checked={files.enabled}
    disabled={changing.busy}
    onchange={toggle}
  />
  <SettingRow
    title={m.desktop_files_default_apps()}
    tip={m.desktop_files_default_apps_tip()}
  >
    <button
      type="button"
      class="btn btn-sm"
      onclick={() => openFilesDefaults().catch(() => undefined)}
    >
      {m.menu_open()}
    </button>
  </SettingRow>
  <ErrorAlert message={changing.failure} />
{/if}

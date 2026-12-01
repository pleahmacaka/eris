<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import ToggleRow from "@atrix/ui/settings/ToggleRow.svelte"
import Icon from "@iconify/svelte"
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart"
import DesktopSection from "./DesktopSection.svelte"
import { desktopSettings, windows } from "./desktop.svelte.ts"
import FilesDefaultRows from "./FilesDefaultRows.svelte"

const components = $derived(desktopSettings.components)

let autostart = $state<boolean | null>(null)

const readAutostart = () =>
  isEnabled()
    .then(on => (autostart = on))
    .catch(() => (autostart = null))

const setAutostart = async (on: boolean) => {
  await (on ? enable() : disable()).catch(() => undefined)
  await readAutostart()
}

$effect(() => {
  readAutostart()
})
</script>

{#if components}
  <DesktopSection id="components" title={m.desktop_product_de()}>
    {#if windows}
      <ToggleRow
        title={m.desktop_component_shell()}
        tip={components.agent
          ? m.desktop_component_shell_tip()
          : m.desktop_component_keep_one_tip()}
        checked={components.shell}
        disabled={!components.agent}
        onchange={on => desktopSettings.setComponent("shell", on)}
      />
    {/if}
    <ToggleRow
      title={m.desktop_component_files()}
      tip={m.desktop_component_files_tip()}
      checked={components.files}
      onchange={on => desktopSettings.setComponent("files", on)}
    />
    {#if windows && components.files && desktopSettings.launched?.files}
      <FilesDefaultRows />
    {/if}
    <ToggleRow
      title={m.desktop_component_terminal()}
      tip={m.desktop_component_terminal_tip()}
      checked={components.terminal}
      onchange={on => desktopSettings.setComponent("terminal", on)}
    />
    {#if autostart !== null}
      <ToggleRow
        title={m.desktop_autostart()}
        tip={m.desktop_autostart_tip()}
        checked={autostart}
        onchange={setAutostart}
      />
    {/if}
  </DesktopSection>
  <DesktopSection title={m.desktop_product_ai()}>
    <ToggleRow
      title={m.desktop_component_agent()}
      tip={!windows
        ? m.desktop_component_agent_required_tip()
        : components.shell
          ? m.desktop_component_agent_tip()
          : m.desktop_component_keep_one_tip()}
      checked={components.agent}
      disabled={!windows || !components.shell}
      onchange={on => desktopSettings.setComponent("agent", on)}
    />
  </DesktopSection>
  {#if desktopSettings.restartPending}
    <div role="status" class="alert alert-info alert-soft text-sm">
      <Icon icon="lucide:rotate-cw" class="size-4 shrink-0" />
      <span class="min-w-0 flex-1">{m.desktop_restart_pending()}</span>
      <button
        type="button"
        class="btn btn-primary btn-sm"
        disabled={desktopSettings.saving.busy}
        onclick={desktopSettings.restart}
      >
        {m.update_restart()}
      </button>
    </div>
  {/if}
{/if}

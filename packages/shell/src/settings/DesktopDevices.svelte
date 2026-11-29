<script lang="ts">
import { settings } from "@atrix/core/store/settings.svelte.ts"
import PairPanel from "@atrix/host/devices/PairPanel.svelte"
import { roster } from "@atrix/host/devices/roster.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"
import DesktopSection from "./DesktopSection.svelte"

$effect(() => roster.watch())
</script>

<DesktopSection id="devices">
  <SettingRow title={m.device_name()} tip={m.device_name_tip()}>
    <input
      class="input input-sm w-48 max-sm:w-full"
      aria-label={m.device_name()}
      value={settings.deviceName}
      onchange={e => roster.rename(e.currentTarget.value)}
    />
  </SettingRow>
</DesktopSection>
{#if roster.started}
  <PairPanel source={roster} />
{:else}
  <EmptyState icon="lucide:radio-tower" text={m.desktop_devices_waiting()} />
{/if}

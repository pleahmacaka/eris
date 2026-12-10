<script lang="ts">
import { settings } from "@eris/core/store/settings.svelte.ts"
import { m } from "@eris/i18n/messages.js"
import EmptyState from "@eris/ui/EmptyState.svelte"
import SettingRow from "@eris/ui/SettingRow.svelte"
import PairPanel from "#lib/devices/PairPanel.svelte"
import { roster } from "#lib/devices/roster.svelte.ts"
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

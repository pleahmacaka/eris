<script lang="ts">
import { SUBMIT_HOURS, settings } from "@atrix/core/store/settings.svelte.ts"
import { scheduleSubmit, submission, usageGraph } from "@atrix/host/store/usageGraph.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import Segmented from "@atrix/ui/Segmented.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"

const OFF = "off"

const LABELS: Record<number, () => string> = {
  1: m.device_submit_hourly,
  6: m.device_submit_six,
  24: m.device_submit_daily,
}

const MODES = [
  { id: OFF, label: m.device_submit_off() },
  { id: "0", label: m.device_submit_none() },
  ...SUBMIT_HOURS.map(hour => ({ id: String(hour), label: LABELS[hour]() })),
]

const mode = $derived(settings.tokscale ? String(settings.tokscaleSubmit) : OFF)

const pick = (id: string) => {
  const on = id !== OFF

  if (on !== settings.tokscale) {
    usageGraph.reset()
    settings.setTokscale(on)
  }

  if (on) {
    scheduleSubmit(Number(id))
  }
}
</script>

<SettingRow icon="lucide:chart-column-big" title={m.device_tokscale()} tip={m.device_tokscale_tip()}>
  <Segmented label={m.device_tokscale()} items={MODES} value={mode} onpick={pick} />
</SettingRow>

<ErrorAlert message={usageGraph.failure ?? submission.failure} />

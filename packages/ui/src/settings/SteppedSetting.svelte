<script lang="ts">
import type { Bounds } from "@atrix/core/store/settings.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import SettingRow from "#lib/SettingRow.svelte"
import Stepper from "#lib/Stepper.svelte"

let {
  title,
  tip,
  value,
  range,
  onchange,
  unit = "",
}: {
  title: string
  tip?: string
  value: number
  range: Bounds
  onchange: (value: number) => void
  unit?: string
} = $props()
</script>

<SettingRow {title} {tip}>
  <button
    type="button"
    class={["btn btn-sm", value === range.base && "invisible"]}
    onclick={() => onchange(range.base)}
  >
    {m.common_reset()}
  </button>
  <Stepper label={title} {value} {range} {unit} {onchange} />
</SettingRow>

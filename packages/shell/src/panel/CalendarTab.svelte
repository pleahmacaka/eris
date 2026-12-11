<script lang="ts">
import { m } from "@eris/i18n/messages.js"
import { getLocale } from "@eris/i18n/runtime.js"
import Section from "@eris/ui/Section.svelte"
import Segmented from "@eris/ui/Segmented.svelte"
import Select from "@eris/ui/Select.svelte"
import SettingRow from "@eris/ui/SettingRow.svelte"
import { holidays, prefs } from "#lib/calendar/calendar.svelte.ts"
import { regions } from "#lib/calendar/holidays.ts"
import { reminderLabel } from "#lib/calendar/labels.ts"
import { REMINDERS, type TimePicker } from "#lib/calendar/types.ts"

let { title }: { title?: string } = $props()

$effect(() => {
  void holidays.load()
})

const regionOptions = $derived.by(() => {
  const names = new Intl.DisplayNames([getLocale()], { type: "region" })

  return [
    { value: "system", label: m.calendar_region_system() },
    ...(holidays.ready ? regions() : []).map(code => ({
      value: code,
      label: names.of(code) ?? code,
      keywords: [code],
    })),
  ]
})

const WEEK_STARTS = [
  { id: "0" as const, label: m.calendar_sunday() },
  { id: "1" as const, label: m.calendar_monday() },
]

const NONE = "none"

const REMINDER_OPTIONS = REMINDERS.map(minutes => ({
  value: minutes === null ? NONE : String(minutes),
  label: reminderLabel(minutes),
}))

const TIME_PICKER_ITEMS: { id: TimePicker; label: string }[] = [
  { id: "wheel", label: m.calendar_time_picker_wheel() },
  { id: "clock", label: m.calendar_time_picker_clock() },
]
</script>

<Section {title}>
  <SettingRow title={m.calendar_week_start()} tip={m.calendar_week_start_tip()}>
    <Segmented
      label={m.calendar_week_start()}
      items={WEEK_STARTS}
      value={prefs.weekStartsOn === 1 ? "1" : "0"}
      onpick={id => prefs.setWeekStart(id === "1" ? 1 : 0)}
    />
  </SettingRow>
  <SettingRow title={m.calendar_week_numbers()} tip={m.calendar_week_numbers_tip()}>
    <input
      type="checkbox"
      class="toggle toggle-sm toggle-primary"
      aria-label={m.calendar_week_numbers()}
      checked={prefs.weekNumbers}
      onchange={e => prefs.setWeekNumbers(e.currentTarget.checked)}
    />
  </SettingRow>
  <SettingRow title={m.calendar_default_reminder()} tip={m.calendar_default_reminder_tip()}>
    <Select
      label={m.calendar_default_reminder()}
      class="w-48 max-sm:w-full"
      options={REMINDER_OPTIONS}
      value={prefs.reminder === null ? NONE : String(prefs.reminder)}
      onchange={value => prefs.setReminder(value === NONE ? null : Number(value))}
    />
  </SettingRow>
  <SettingRow title={m.calendar_time_picker()} tip={m.calendar_time_picker_tip()}>
    <Segmented
      label={m.calendar_time_picker()}
      items={TIME_PICKER_ITEMS}
      value={prefs.timePicker}
      onpick={prefs.setTimePicker}
    />
  </SettingRow>
  <SettingRow title={m.calendar_region()} tip={m.calendar_region_tip()}>
    <Select
      label={m.calendar_region()}
      class="w-48 max-sm:w-full"
      options={regionOptions}
      value={prefs.region}
      onchange={prefs.setRegion}
    />
  </SettingRow>
</Section>

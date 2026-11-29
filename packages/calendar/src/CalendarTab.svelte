<script lang="ts">
import { platform } from "@atrix/core/platform.ts"
import { requestCalendarAccess, syncNow } from "@atrix/host/calendar/android.svelte.ts"
import { holidays, prefs } from "@atrix/host/calendar/calendar.svelte.ts"
import { regions } from "@atrix/host/calendar/holidays.ts"
import { reminderLabel } from "@atrix/host/calendar/labels.ts"
import { REMINDERS, type TimePicker } from "@atrix/host/calendar/types.ts"
import { m } from "@atrix/i18n/messages.js"
import { getLocale } from "@atrix/i18n/runtime.js"
import { Attempt } from "@atrix/ui/attempt.svelte.ts"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import Section from "@atrix/ui/Section.svelte"
import Segmented from "@atrix/ui/Segmented.svelte"
import Select from "@atrix/ui/Select.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"

let { title }: { title?: string } = $props()

const syncing = new Attempt()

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

const toggleAndroid = (on: boolean) =>
  syncing.run(async () => {
    if (on && !(await requestCalendarAccess())) {
      throw new Error(m.calendar_android_denied())
    }

    prefs.setAndroidSync(on)

    if (on) {
      await syncNow()
    }
  })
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
  {#if platform === "android"}
    <SettingRow title={m.calendar_android_sync()} tip={m.calendar_android_sync_tip()}>
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        aria-label={m.calendar_android_sync()}
        checked={prefs.androidSync}
        disabled={syncing.busy}
        onchange={e => toggleAndroid(e.currentTarget.checked)}
      />
    </SettingRow>
  {/if}
</Section>
<ErrorAlert message={syncing.failure} />
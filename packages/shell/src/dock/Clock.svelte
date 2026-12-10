<script lang="ts">
  import { getLocale } from "@eris/i18n/runtime.js"
  import type { ClockAlign } from "#lib/settings/index.ts"

  type Props = {
    clock24h: boolean
    showSeconds: boolean
    align?: ClockAlign
    compact?: boolean
  }

  let {
    clock24h,
    showSeconds,
    align = "end",
    compact = false,
  }: Props = $props()

  const ALIGN: Record<ClockAlign, string> = {
    start: "items-start text-left",
    center: "items-center text-center",
    end: "items-end text-right",
  }

  const locale = getLocale()

  let now = $state(new Date())

  $effect(() => {
    const step = showSeconds ? 1_000 : 60_000
    let timer: ReturnType<typeof setTimeout> | undefined

    const tick = () => {
      now = new Date()
      timer = setTimeout(tick, step - (Date.now() % step))
    }

    tick()

    return () => clearTimeout(timer)
  })

  const time = $derived(
    now.toLocaleTimeString(locale, {
      hour: clock24h ? "2-digit" : "numeric",
      minute: "2-digit",
      second: showSeconds ? "2-digit" : undefined,
      hour12: !clock24h,
    }),
  )

  const date = $derived(
    now.toLocaleDateString(locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
  )
</script>

<div
  class={[
    "flex h-auto min-h-0 gap-0 px-2.5 font-normal",
    "leading-tight tabular-nums",
    compact ? "flex-row-reverse items-center gap-2 py-1" : ["flex-col py-1", ALIGN[align]],
  ]}
>
  <span class="text-xs font-medium whitespace-nowrap">{time}</span>

  <span class="text-xs whitespace-nowrap text-base-content/60">{date}</span>
</div>

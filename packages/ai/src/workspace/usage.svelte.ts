import { settings } from "@atrix/core/store/settings.svelte.ts"
import { usageGraph } from "@atrix/host/store/usageGraph.svelte.ts"
import { getLocale } from "@atrix/i18n/runtime.js"
import { untrack } from "svelte"

const GRADES = [
  "",
  "var(--graph-1)",
  "var(--graph-2)",
  "var(--graph-3)",
  "var(--graph-4)",
]

const dated = new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium" })

export const createUsage = () => {
  const enabled = $derived(settings.tokscale)
  const days = $derived(usageGraph.days)

  $effect(() => {
    if (settings.tokscale) {
      untrack(() => usageGraph.load())
    }
  })

  return {
    enabled: () => enabled,
    days: () => days,
    total: usageGraph.total,
    gradeOf: (level: number) => (level ? GRADES[level] : undefined),
    dateOf: (day: string) =>
      dated.format(new Date([day, "T00:00:00"].join(""))),
  }
}

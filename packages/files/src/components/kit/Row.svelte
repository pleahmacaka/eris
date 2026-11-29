<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import { hoverTip } from "@atrix/ui/tooltip.ts"
import Icon from "@iconify/svelte"
import type { Snippet } from "svelte"

let {
  label,
  tip,
  value,
  stacked = false,
  onreset,
  children,
}: {
  label: string
  tip: string
  value?: string
  stacked?: boolean
  onreset?: () => void
  children?: Snippet
} = $props()
</script>

<div
  data-row={label}
  class={[
    "group/row flex gap-4 px-4 py-3",
    stacked ? "flex-col" : "items-center justify-between",
  ]}
>
  <div class="flex min-w-0 grow items-center justify-between gap-3">
    <div class="flex min-w-0 items-center gap-1.5">
      <span
        class="min-w-0 text-sm font-medium"
        {@attach hoverTip(() => tip, "bottom-start")}
      >
        {label}
      </span>

      {#if onreset}
        <button
          type="button"
          class={[
            "btn btn-ghost btn-circle btn-xs shrink-0 opacity-0",
            "transition-opacity duration-120 group-hover/row:opacity-60",
            "hover:opacity-100 focus-visible:opacity-100",
          ]}
          aria-label={m.common_reset()}
          title={m.common_reset()}
          onclick={onreset}
        >
          <Icon icon="lucide:rotate-ccw" class="size-3.5" />
        </button>
      {/if}
    </div>

    {#if value !== undefined}
      <span class="text-xs text-base-content/70 tabular-nums">{value}</span>
    {/if}
  </div>

  {#if children}
    <div
      class={["shrink-0", stacked && "w-full"]}
      {@attach hoverTip(() => tip, "bottom-end")}
    >
      {@render children()}
    </div>
  {/if}
</div>

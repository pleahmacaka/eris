<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import { rootRem } from "../../pointer"
import type { Explorer } from "../../store/explorer.svelte"
import { sidebarLabel } from "../../store/sidebar"

let { explorer }: { explorer: Explorer } = $props()

const OFFSET = 16
</script>

{#if explorer.dropHint}
  {@const hint = explorer.dropHint}

  <div
    class={[
      "pointer-events-none fixed z-50 flex max-w-72 items-center gap-2 rounded-field",
      "border border-base-content/10 bg-base-100/95 px-2.5 py-1.5 text-sm shadow-lg",
    ]}
    style:left="{(hint.x + OFFSET) / rootRem()}rem"
    style:top="{(hint.y + OFFSET) / rootRem()}rem"
    role="status"
  >
    <span
      class={[
        "badge badge-sm shrink-0 gap-1",
        hint.move ? "badge-primary" : "badge-success",
      ]}
    >
      <Icon
        icon={hint.move ? "lucide:move-right" : "lucide:copy-plus"}
        class="size-3"
      />
      {hint.move ? m.files_drop_move() : m.files_drop_copy()}
    </span>

    <Icon icon="lucide:folder" class="size-4 shrink-0 text-primary" />
    <span class="min-w-0 truncate font-medium">{sidebarLabel(hint.into)}</span>

    {#if hint.count > 1}
      <span class="shrink-0 text-xs text-base-content/55">
        {m.files_drop_items({ count: hint.count })}
      </span>
    {/if}
  </div>
{/if}

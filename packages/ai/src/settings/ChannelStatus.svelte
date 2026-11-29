<script lang="ts">
import { liveOf } from "@atrix/host/channels/store.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"

let { provider }: { provider: string } = $props()

const status = $derived(liveOf(provider).status)
</script>

<span class="flex items-center gap-1.5 text-xs whitespace-nowrap text-base-content/70">
  {#if status === "on"}
    <Icon icon="lucide:circle-check" class="size-3.5 text-success" />
    {m.channels_on()}
  {:else if status === "connecting"}
    <span class="loading loading-spinner loading-xs"></span>
    {m.channels_connecting()}
  {:else}
    <Icon icon="lucide:circle-dashed" class="size-3.5 text-base-content/50" />
    {m.channels_off()}
  {/if}
</span>
<script lang="ts">
import { modelIcon } from "@atrix/host/store/gateways.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import IconSelect from "@atrix/ui/IconSelect.svelte"
import Icon from "@iconify/svelte"

let {
  gateway,
  value = $bindable(),
  onchange,
}: { gateway: string; value: string; onchange?: () => void } = $props()

let ids = $state<string[]>([])

const load = async () => {
  if (ids.length > 0) {
    return
  }

  const { modelIds } = await import("@atrix/host/chat/live.svelte.ts")

  ids = await modelIds(gateway)
}

const choices = $derived(ids.map(id => ({ value: id, name: id, icon: modelIcon(id) })))

const pick = (id: string) => {
  value = id
  onchange?.()
}

$effect(() => {
  load()
})
</script>

{#if ids.length > 0}
  <IconSelect icon="lucide:cpu" label={m.chat_model()} {value} {choices} onchange={pick} />
{:else}
  <label class="input input-ghost input-sm w-60 min-w-0 max-sm:w-full" title={m.chat_model()}>
    <Icon icon="lucide:cpu" class="size-4 shrink-0 opacity-60" />
    <input class="min-w-0 grow" aria-label={m.chat_model()} bind:value {onchange} onfocus={load} />
  </label>
{/if}

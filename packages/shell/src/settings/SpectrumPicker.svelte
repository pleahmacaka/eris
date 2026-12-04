<script lang="ts">
  import Icon from "@iconify/svelte"
  import Spectrum from "#lib/dock/Spectrum.svelte"
  import type { SpectrumStyle } from "./model.ts"

  type Props = {
    items: { id: SpectrumStyle; label: string }[]
    value: SpectrumStyle | null
    label: string
    off: string
    onpick: (style: SpectrumStyle | null) => void
  }

  let { items, value, label, off, onpick }: Props = $props()

  const BARS = 12

  const TICK = 90

  let levels = $state.raw<number[]>([])

  $effect(() => {
    let time = 0

    const id = setInterval(() => {
      time += 1
      levels = Array.from({ length: BARS }, (_, index) => {
        const wave = Math.sin(time * 0.35 + index * 0.7) * 0.5 + 0.5
        const bass = index < 3 ? Math.abs(Math.sin(time * 0.9)) : 0

        return Math.min(1, wave * 0.6 + bass * 0.4 + Math.random() * 0.25)
      })
    }, TICK)

    return () => clearInterval(id)
  })
</script>

{#snippet tile(id: SpectrumStyle | null, text: string)}
  <button
    type="button"
    aria-pressed={value === id}
    class={[
      "flex cursor-pointer flex-col items-center gap-1.5 rounded-field border p-2",
      "transition-colors duration-140",
      value === id
        ? "border-primary bg-primary/8 text-primary"
        : "border-base-300 hover:bg-base-content/5",
    ]}
    onclick={() => onpick(id)}
  >
    {#if id}
      <Spectrum style={id} preview={levels} bars={BARS} height={20} gap={1} width={3} />
    {:else}
      <Icon icon="lucide:circle-off" class="size-5 opacity-60" />
    {/if}

    <span class="text-xs">{text}</span>
  </button>
{/snippet}

<fieldset class="grid grid-cols-4 gap-2" aria-label={label}>
  {@render tile(null, off)}
  {#each items as item (item.id)}
    {@render tile(item.id, item.label)}
  {/each}
</fieldset>

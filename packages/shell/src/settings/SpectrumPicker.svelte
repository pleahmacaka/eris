<script lang="ts">
  import Spectrum from "#lib/dock/Spectrum.svelte"
  import type { SpectrumStyle } from "./model.ts"

  type Props = {
    items: { id: SpectrumStyle; label: string }[]
    value: SpectrumStyle
    label: string
    onpick: (style: SpectrumStyle) => void
  }

  let { items, value, label, onpick }: Props = $props()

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

<fieldset class="grid grid-cols-4 gap-2" aria-label={label}>
  {#each items as item (item.id)}
    <button
      type="button"
      aria-pressed={value === item.id}
      class={[
        "flex cursor-pointer flex-col items-center gap-1.5 rounded-field border p-2",
        "transition-colors duration-140",
        value === item.id
          ? "border-primary bg-primary/8 text-primary"
          : "border-base-300 hover:bg-base-content/5",
      ]}
      onclick={() => onpick(item.id)}
    >
      <Spectrum style={item.id} preview={levels} bars={BARS} height={20} gap={1} width={3} />

      <span class="text-xs">{item.label}</span>
    </button>
  {/each}
</fieldset>

<script lang="ts">
  import { listen } from "@tauri-apps/api/event"
  import { untrack } from "svelte"
  import { fade } from "svelte/transition"
  import * as native from "#lib/native/index.js"
  import type { SpectrumStyle } from "#lib/settings/index.ts"
  import { dockAwake } from "./dock.svelte"
  import { rem } from "./rem.svelte"

  type Props = {
    style?: SpectrumStyle
    bars?: number
    height?: number
    gap?: number
    width?: number
    preview?: number[]
  }

  let {
    style = "bars",
    bars = 24,
    height = 18,
    gap = 2,
    width = 4,
    preview,
  }: Props = $props()

  const DOT = 6

  const RISE = 0.6

  const FALL = 0.82

  const PEAK_FALL = 0.025

  const CAP = 2

  let levels = $state.raw<number[]>([])

  let peaks = $state.raw<number[]>([])

  const ease = (previous: number[], next: number[]) =>
    next.map((level, index) => {
      const before = previous[index] ?? 0

      return level > before ? before + (level - before) * RISE : Math.max(level, before * FALL)
    })

  $effect(() => {
    if (preview || !dockAwake.visible) {
      return
    }

    native.spectrumStart().catch(() => undefined)

    const stop = listen<number[]>("spectrum", e => {
      levels = ease(levels, e.payload)
    })

    return () => {
      stop.then(off => off()).catch(() => undefined)
      native.spectrumStop().catch(() => undefined)
    }
  })

  const source = $derived(preview ?? levels)

  const shown = $derived.by(() => {
    if (source.length === 0) {
      return Array.from({ length: bars }, () => 0)
    }

    const step = source.length / bars

    return Array.from({ length: bars }, (_, index) => {
      const from = Math.floor(index * step)
      const to = Math.max(from + 1, Math.floor((index + 1) * step))

      return Math.max(...source.slice(from, to))
    })
  })

  $effect(() => {
    if (style !== "peaks") {
      return
    }

    const current = shown
    const previous = untrack(() => peaks)

    peaks = current.map((level, index) => Math.max(level, (previous[index] ?? 0) - PEAK_FALL))
  })

  const size = (level: number) => Math.max(2, Math.round(level * height))

  const scale = (level: number) => size(level) / height

  const dot = (level: number) =>
    `translateY(${rem(-Math.round(level * (height - 4)))}) scaleY(${(Math.round(level * 4) + 2) / DOT})`

  const span = $derived(bars * width + Math.max(0, bars - 1) * gap)

  const xOf = (index: number) => index * (width + gap) + width / 2

  const curve = (points: [number, number][]) => {
    const [first, ...rest] = points

    if (!first) {
      return ""
    }

    let path = `M ${first[0].toFixed(1)} ${first[1].toFixed(1)}`

    rest.forEach((point, index) => {
      const previous = points[index]
      const midX = (previous[0] + point[0]) / 2
      const midY = (previous[1] + point[1]) / 2

      path += ` Q ${previous[0].toFixed(1)} ${previous[1].toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`
    })

    const last = points.at(-1) ?? first

    return `${path} L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`
  }

  const linePath = $derived(curve(shown.map((level, index) => [xOf(index), height - 1 - level * (height - 2)])))

  const areaPath = $derived(
    linePath ? `${linePath} L ${xOf(bars - 1).toFixed(1)} ${height} L ${xOf(0).toFixed(1)} ${height} Z` : "",
  )

  const ribbonPath = $derived.by(() => {
    const middle = height / 2
    const top = curve(shown.map((level, index) => [xOf(index), middle - Math.max(0.5, level * middle)]))
    const bottom = curve(
      [...shown].reverse().map((level, index) => [xOf(bars - 1 - index), middle + Math.max(0.5, level * middle)]),
    )

    return top ? `${top} L ${bottom.slice(2)} Z` : ""
  })

  const morph = "d 120ms ease-out"
</script>

<div class="grid">
  {#key style}
    <div class="col-start-1 row-start-1" transition:fade={{ duration: 140 }}>
      {#if style === "line" || style === "ribbon"}
        <svg
          class="block shrink-0 overflow-visible"
          style:width={rem(span)}
          style:height={rem(height)}
          viewBox="0 0 {span} {height}"
          aria-hidden="true"
        >
          {#if style === "line"}
            <path class="fill-primary/20" style:d={`path("${areaPath}")`} style:transition={morph}></path>
            <path
              class="fill-none stroke-primary"
              stroke-width="1.5"
              stroke-linecap="round"
              style:d={`path("${linePath}")`}
              style:transition={morph}
            ></path>
          {:else}
            <path class="fill-primary/60" style:d={`path("${ribbonPath}")`} style:transition={morph}></path>
          {/if}
        </svg>
      {:else}
        <div class="flex items-end" style:height={rem(height)} style:gap={rem(gap)} aria-hidden="true">
          {#each shown as level, index (index)}
            {#if style === "dots"}
              <span
                class={[
                  "shrink-0 origin-bottom rounded-full bg-primary",
                  "transition-transform duration-120",
                ]}
                style:width={rem(width)}
                style:height={rem(DOT)}
                style:opacity={0.25 + level * 0.75}
                style:transform={dot(level)}
              ></span>
            {:else if style === "mirror"}
              <span
                class="flex shrink-0 flex-col items-center justify-center gap-0.25"
                style:width={rem(width)}
                style:height={rem(height)}
              >
                <span
                  class={[
                    "w-full origin-bottom rounded-full bg-primary/70",
                    "transition-transform duration-120",
                  ]}
                  style:height={rem(height / 2)}
                  style:transform="scaleY({scale(level)})"
                ></span>

                <span
                  class={[
                    "w-full origin-top rounded-full bg-primary/40",
                    "transition-transform duration-120",
                  ]}
                  style:height={rem(height / 2)}
                  style:transform="scaleY({scale(level)})"
                ></span>
              </span>
            {:else if style === "wave"}
              <span
                class={[
                  "shrink-0 origin-bottom rounded-full bg-linear-to-t",
                  "from-primary/30 to-primary transition-transform duration-120",
                ]}
                style:width={rem(width)}
                style:height={rem(height)}
                style:transform="scaleY({scale(level)})"
              ></span>
            {:else if style === "peaks"}
              <span class="relative shrink-0" style:width={rem(width)} style:height={rem(height)}>
                <span
                  class={[
                    "absolute inset-x-0 bottom-0 origin-bottom rounded-sm bg-primary/60",
                    "transition-transform duration-120",
                  ]}
                  style:height={rem(height)}
                  style:transform="scaleY({scale(level)})"
                ></span>

                <span
                  class="absolute inset-x-0 bottom-0 rounded-full bg-primary transition-transform duration-200 ease-out"
                  style:height={rem(CAP)}
                  style:transform="translateY({rem(-Math.round((peaks[index] ?? 0) * (height - CAP)))})"
                ></span>
              </span>
            {:else}
              <span
                class={[
                  "shrink-0 origin-bottom rounded-sm bg-primary",
                  "transition-transform duration-120",
                ]}
                style:width={rem(width)}
                style:height={rem(height)}
                style:transform="scaleY({scale(level)})"
                style:opacity={0.45 + level * 0.55}
              ></span>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/key}
</div>

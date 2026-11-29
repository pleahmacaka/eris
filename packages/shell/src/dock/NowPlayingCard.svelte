<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import IconButton from "@atrix/ui/IconButton.svelte"
  import Icon from "@iconify/svelte"
  import type { SpectrumStyle } from "#lib/settings/index.ts"
  import { nowPlaying } from "./nowPlaying.svelte.ts"
  import Spectrum from "./Spectrum.svelte"

  let { spectrum = null }: { spectrum?: SpectrumStyle | null } = $props()

  const BAR_WIDTH = 10

  const SPECTRUM_HEIGHT = 110

  let cardWidth = $state(0)

  const status = $derived(nowPlaying.status)

  const subtitle = $derived(
    status ? [status.artist, status.app].filter(Boolean).join(", ") : "",
  )

  const level = $derived(Math.round((nowPlaying.volume?.level ?? 0) * 100))

  $effect(() => {
    nowPlaying.readVolume()
  })
</script>

<div class="relative isolate flex flex-col gap-3 overflow-hidden p-3" bind:clientWidth={cardWidth}>
  {#if spectrum && status?.playing}
    <div
      class={[
        "pointer-events-none absolute inset-x-0 bottom-0 -z-10 flex",
        "justify-center opacity-20",
      ]}
    >
      <Spectrum
        style={spectrum}
        bars={Math.max(4, Math.floor(cardWidth / BAR_WIDTH))}
        height={SPECTRUM_HEIGHT}
        gap={0}
        width={BAR_WIDTH}
      />
    </div>
  {/if}

  <div class="min-w-0">
    <p class="truncate text-sm font-medium" title={status?.title}>
      {status?.title || m.dock_media_nothing()}
    </p>

    <p class="truncate text-xs text-base-content/60" title={subtitle}>
      {subtitle || m.dock_media_no_info()}
    </p>
  </div>

  <div class="flex items-center justify-center gap-1">
    <IconButton
      icon="lucide:skip-back"
      label={m.dock_media_previous()}
      size="sm"
      iconClass="size-3.5"
      onclick={() => nowPlaying.send("previous")}
    />

    <IconButton
      icon={status?.playing ? "lucide:pause" : "lucide:play"}
      label={status?.playing ? m.dock_media_pause() : m.dock_media_play()}
      title={nowPlaying.failed ? m.dock_media_failed() : undefined}
      size="sm"
      tone="primary"
      class={nowPlaying.failed ? "text-error" : undefined}
      onclick={() => nowPlaying.send("playpause")}
    />

    <IconButton
      icon="lucide:skip-forward"
      label={m.dock_media_next()}
      size="sm"
      iconClass="size-3.5"
      onclick={() => nowPlaying.send("next")}
    />
  </div>

  <div class="flex items-center gap-2">
    <Icon icon="lucide:volume-2" class="size-4 shrink-0 text-base-content/60" />

    <input
      type="range"
      class="range range-primary range-xs grow"
      min="0"
      max="100"
      value={level}
      aria-label={m.dock_volume()}
      oninput={e => nowPlaying.setLevel(Number(e.currentTarget.value) / 100)}
    />

    <span class="w-10 shrink-0 text-right text-xs tabular-nums text-base-content/70">
      {level}%
    </span>
  </div>
</div>

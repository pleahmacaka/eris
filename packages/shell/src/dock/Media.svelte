<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import IconButton from "@atrix/ui/IconButton.svelte"
  import Popover, { type Placement } from "@atrix/ui/Popover.svelte"
  import Icon from "@iconify/svelte"
  import type { SpectrumStyle } from "#lib/settings/index.ts"
  import NowPlayingCard from "./NowPlayingCard.svelte"
  import { nowPlaying } from "./nowPlaying.svelte.ts"
  import { bubble, bubblePlacement } from "./popovers"
  import Spectrum from "./Spectrum.svelte"

  type Props = {
    compact?: boolean
    spectrum?: boolean
    spectrumStyle?: SpectrumStyle
    placement: Placement
    owned?: boolean
  }

  let {
    compact = false,
    spectrum = true,
    spectrumStyle = "bars",
    placement,
    owned = false,
  }: Props = $props()

  const STEP = 0.05
  const BAR_WIDTH = 10
  const SPECTRUM_HEIGHT = 28

  const status = $derived(nowPlaying.status)
  const failed = $derived(nowPlaying.failed)
  let open = $state(false)
  let stripWidth = $state(0)
  let stripHeight = $state(0)

  $effect(() => nowPlaying.start())

  const send = nowPlaying.send

  const onwheel = (e: WheelEvent) => {
    if (!nowPlaying.volume) {
      nowPlaying.readVolume()

      return
    }

    e.preventDefault()
    nowPlaying.setLevel(nowPlaying.volume.level + (e.deltaY < 0 ? STEP : -STEP))
  }

  const label = $derived(
    status ? [status.title, status.artist, status.app].filter(Boolean).join(", ") : "",
  )

</script>

{#snippet controls(size: "xs" | "sm")}
  <IconButton
    icon="lucide:skip-back"
    label={m.dock_media_previous()}
    {size}
    iconClass="size-3.5"
    onclick={() => send("previous")}
  />

  <IconButton
    icon={status?.playing ? "lucide:pause" : "lucide:play"}
    label={status?.playing ? m.dock_media_pause() : m.dock_media_play()}
    title={failed ? m.dock_media_failed() : label}
    {size}
    tone={size === "sm" && open ? "primary" : "ghost"}
    class={failed ? "text-error" : undefined}
    onclick={() => send("playpause")}
  />

  <IconButton
    icon="lucide:skip-forward"
    label={m.dock_media_next()}
    {size}
    iconClass="size-3.5"
    onclick={() => send("next")}
  />
{/snippet}

{#if status && !owned}
  <fieldset
    class={[
      "relative isolate flex h-full min-w-0 items-center gap-0.5 overflow-hidden",
    ]}
    bind:clientWidth={stripWidth}
    bind:clientHeight={stripHeight}
    aria-label={m.dock_media()}
  >
    {#if spectrum && status.playing}
      <div class={[
        "pointer-events-none absolute inset-x-0 bottom-0 -z-10 flex",
        "justify-center opacity-30",
      ]}>
        <Spectrum
          style={spectrumStyle}
          bars={Math.max(4, Math.floor(stripWidth / BAR_WIDTH))}
          height={stripHeight || SPECTRUM_HEIGHT}
          gap={0}
          width={BAR_WIDTH}
        />
      </div>
    {/if}

    {@render controls("xs")}

    <Popover class={bubble(placement)} label={m.dock_now_playing()} placement={bubblePlacement(placement)} width="w-80" bind:open>
      {#snippet trigger(p)}
        <button
          {...p}
          type="button"
          class={[
            "btn btn-ghost btn-xs max-w-32 justify-start px-1.5 font-normal",
            compact && "btn-square",
          ]}
          title={label}
          aria-label={m.dock_now_playing()}
          {onwheel}
        >
          {#if compact || !status?.title}
            <Icon icon="lucide:music" class="size-3.5 shrink-0" />
          {:else}
            <span class="truncate text-xs text-base-content/70">{status.title}</span>
          {/if}
        </button>
      {/snippet}

      <NowPlayingCard spectrum={spectrum ? spectrumStyle : null} />
    </Popover>
  </fieldset>
{/if}

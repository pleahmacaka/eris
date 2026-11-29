<script module lang="ts">
  export const MAGNIFY_BOOST = 0.55
  export const MAGNIFY_SPREAD = 78
  export const APP_DRAG = "application/x-atrix-app"
</script>

<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { contextMenu, type MenuItem } from "@atrix/ui/contextMenu.svelte.ts"
  import IconButton from "@atrix/ui/IconButton.svelte"
  import { motion } from "@atrix/ui/motion.ts"
  import Popover from "@atrix/ui/Popover.svelte"
  import { hideTip, showTip } from "@atrix/ui/tooltip.ts"
  import Icon from "@iconify/svelte"
  import { cubicOut } from "svelte/easing"
  import { fade } from "svelte/transition"
  import * as native from "#lib/native/index.js"
  import type { SpectrumStyle } from "#lib/settings/index.ts"
  import {
    type DockGroup,
    iconFor,
    refreshDock,
    setDockPin,
  } from "./dock.svelte"
  import NowPlayingCard from "./NowPlayingCard.svelte"
  import { nowPlaying } from "./nowPlaying.svelte.ts"
  import { barFill, clearBar } from "./popovers"
  import { closePreview, dismissPreview, openPreview, togglePreview } from "./preview.svelte"
  import { rem } from "./rem.svelte"
  import Spectrum from "./Spectrum.svelte"

  type Props = {
    group: DockGroup
    size: number
    edge: "top" | "bottom"
    mac: boolean
    foreground: number | undefined
    pointerX?: number | null
    strength?: number
    dragging?: boolean
    dropBefore?: boolean
    dropAfter?: boolean
    playing?: boolean
    spectrum?: SpectrumStyle | null
    onmediawidth?: (width: number) => void
    ondragstart?: () => void
    ondragend?: () => void
  }

  let {
    group,
    size,
    edge,
    mac,
    foreground,
    pointerX = null,
    strength = 0,
    dragging = false,
    dropBefore = false,
    dropAfter = false,
    playing = false,
    spectrum = null,
    onmediawidth,
    ondragstart,
    ondragend,
  }: Props = $props()

  const MENU_WINDOWS = 5

  const MEDIA_SLIDE = 160

  const SPECTRUM_BAR = 10

  const CONTROLS_FADE = 150

  const SEEK_STEP = 5_000

  let contentWidth = $state(0)

  let hovered = $state(false)

  let focused = $state(false)

  let scrub = $state<number | null>(null)

  let hoverAt = $state<number | null>(null)

  let seekFocused = $state(false)

  let seekBar = $state<HTMLElement>()

  let toggleWidth = $state(0)

  let rootWidth = $state(0)

  let rootHeight = $state(0)

  const media = $derived(playing ? nowPlaying.status : null)

  const mediaWidth = $derived((nowPlaying.folded ? 0 : contentWidth) + toggleWidth)

  const reveal = (_node: Element) => ({
    duration: motion(MEDIA_SLIDE),
    easing: cubicOut,
    css: (t: number) => `grid-template-columns: ${t}fr`,
  })

  // the webview misses pointerleave when the cursor exits the dock window quickly
  $effect(() => {
    if (!hovered) {
      return
    }

    const out = (e: MouseEvent) => {
      if (e.relatedTarget === null) {
        hovered = false
      }
    }
    const blur = () => (hovered = false)

    document.addEventListener("mouseout", out)
    window.addEventListener("blur", blur)

    return () => {
      document.removeEventListener("mouseout", out)
      window.removeEventListener("blur", blur)
    }
  })

  $effect(() => {
    if (playing) {
      onmediawidth?.(mediaWidth)
    }
  })

  const controlsShown = $derived(
    media !== null && !nowPlaying.folded && (hovered || focused || scrub !== null),
  )

  $effect(() => {
    if (!controlsShown) {
      return
    }

    return nowPlaying.watchTimeline()
  })

  const seekFraction = $derived(
    scrub ?? (nowPlaying.duration > 0 ? nowPlaying.elapsed / nowPlaying.duration : 0),
  )

  const clock = (ms: number) => {
    const total = Math.floor(ms / 1000)
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor(total / 60) % 60
    const seconds = String(total % 60).padStart(2, "0")

    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
      : `${minutes}:${seconds}`
  }

  const timeAt = (fraction: number) =>
    `${clock(fraction * nowPlaying.duration)} / ${clock(nowPlaying.duration)}`

  const tipFraction = $derived(scrub ?? hoverAt ?? seekFraction)

  $effect(() => {
    if (!seekBar || !root || (scrub === null && hoverAt === null && !seekFocused)) {
      return
    }

    const bar = seekBar.getBoundingClientRect()
    const item = root.getBoundingClientRect()
    const at = new DOMRect(bar.left + tipFraction * bar.width, item.top, 0, item.height)

    showTip(
      { getBoundingClientRect: () => at },
      timeAt(tipFraction),
      edge === "top" ? "bottom" : "top",
    )

    return hideTip
  })

  const fractionAt = (bar: HTMLElement, x: number) => {
    const box = bar.getBoundingClientRect()

    return Math.min(1, Math.max(0, (x - box.left) / box.width))
  }

  const seekKey = (e: KeyboardEvent) => {
    const target = new Map([
      ["ArrowLeft", nowPlaying.elapsed - SEEK_STEP],
      ["ArrowRight", nowPlaying.elapsed + SEEK_STEP],
      ["Home", 0],
      ["End", nowPlaying.duration],
    ]).get(e.key)

    if (target === undefined) {
      return
    }

    e.preventDefault()
    nowPlaying.seek(target)
  }

  let root = $state<HTMLElement>()

  let iconButton = $state<HTMLButtonElement>()

  let cardOpen = $state(false)
  let icon = $state<string | null>(null)

  $effect(() => {
    iconFor(group.path).then(value => {
      icon = value
    })
  })

  const running = $derived(group.windows.length > 0)

  const active = $derived(
    foreground !== undefined && group.windows.some(w => w.hwnd === foreground),
  )

  const magnify = $derived.by(() => {
    if (!mac || pointerX === null || !iconButton || strength === 0) {
      return 1
    }

    const box = iconButton.getBoundingClientRect()
    const distance = Math.abs(box.left + box.width / 2 - pointerX)

    return 1 + MAGNIFY_BOOST * strength * Math.exp(-((distance / MAGNIFY_SPREAD) ** 2))
  })

  const center = () => {
    const box = iconButton?.getBoundingClientRect()

    return box ? box.left + box.width / 2 : null
  }

  const launch = () => native.launchApp(group.path).catch(() => undefined)

  // the poll is a second behind, so the next click would judge a stale window list
  const activate = async () => {
    const [first] = group.windows

    if (!first) {
      return launch()
    }

    const at = center()

    if (group.windows.length > 1 && at !== null) {
      togglePreview(
        group.windows.map(w => w.hwnd),
        at,
      )

      return
    }

    dismissPreview()

    if (active) {
      const current = group.windows.find(w => w.hwnd === foreground) ?? first

      await native.minimizeWindow(current.hwnd).catch(() => undefined)
    } else {
      await native.activateWindow(first.hwnd).catch(() => undefined)
    }

    await refreshDock()
  }

  const closeAll = async () => {
    for (const w of group.windows) {
      await native.closeWindow(w.hwnd).catch(() => undefined)
    }
  }

  const hover = () => {
    const at = center()

    if (running && at !== null && !contextMenu.current) {
      openPreview(
        group.windows.map(w => w.hwnd),
        at,
      )
    }
  }

  $effect(() => dismissPreview)

  const menuItems = (): MenuItem[] => {
    const windows: MenuItem[] = group.windows.slice(0, MENU_WINDOWS).map(w => ({
      label: w.title,
      icon: w.hwnd === foreground ? "lucide:square-dot" : "lucide:app-window",
      run: () => native.activateWindow(w.hwnd),
    }))

    const pinned = group.pinned !== null

    return [
      ...windows,
      ...(running ? (["separator"] as const) : []),
      { label: m.dock_app_new_window(), icon: "lucide:plus", run: launch },
      {
        label: m.dock_app_open_location(),
        icon: "lucide:folder-open",
        run: () => native.openLocation(group.path),
      },
      {
        label: pinned ? m.dock_app_unpin() : m.dock_app_pin(),
        icon: pinned ? "lucide:pin-off" : "lucide:pin",
        run: () => setDockPin(group.path, !pinned).catch(() => undefined),
      },
      ...(running
        ? ([
            "separator",
            {
              label: m.dock_app_end_task(),
              icon: "lucide:circle-slash",
              danger: true,
              run: () => native.endTask(group.windows.map(w => w.hwnd)),
            },
            { label: m.dock_app_close_all(), icon: "lucide:x", run: closeAll },
          ] as const)
        : []),
    ]
  }

  const dragStart = (e: DragEvent) => {
    e.dataTransfer?.setData("text/plain", group.path)
    e.dataTransfer?.setData(APP_DRAG, group.path)

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move"
    }

    dismissPreview()
    ondragstart?.()
  }
</script>

<div
  bind:this={root}
  bind:clientWidth={rootWidth}
  bind:clientHeight={rootHeight}
  class={[
    "relative isolate flex items-center rounded-field",
    "transition-opacity duration-140",
    dragging && "opacity-30",
  ]}
  role="presentation"
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
  onfocusin={e => (focused = e.target instanceof Element && e.target.matches(":focus-visible"))}
  onfocusout={e => {
    focused =
      e.relatedTarget instanceof Element &&
      e.currentTarget.contains(e.relatedTarget) &&
      e.relatedTarget.matches(":focus-visible")
  }}
>
  {#if media}
    <div
      class="pointer-events-none absolute inset-y-0 left-0 -z-10 rounded-field bg-base-content/8"
      style:right={rem(toggleWidth)}
    ></div>
  {/if}

  {#if media?.playing && spectrum}
    <div
      class={[
        "pointer-events-none absolute inset-y-0 left-0 -z-10 flex items-end justify-center",
        "overflow-hidden rounded-field opacity-30",
      ]}
      style:right={rem(toggleWidth)}
    >
      <Spectrum
        style={spectrum}
        bars={Math.max(4, Math.floor((rootWidth - toggleWidth) / SPECTRUM_BAR))}
        height={rootHeight}
        gap={0}
        width={SPECTRUM_BAR}
      />
    </div>
  {/if}

  {#if dropBefore || dropAfter}
    <span
      class={[
        "pointer-events-none absolute inset-y-1 z-10 w-0.5",
        "rounded-full bg-primary",
        dropBefore ? "-left-0.5" : "-right-0.5",
      ]}
    ></span>
  {/if}

  <button
    bind:this={iconButton}
    type="button"
    draggable="true"
    ondragstart={dragStart}
    {ondragend}
    class={[
      "relative origin-bottom p-0 will-change-transform active:scale-90",
      mac
        ? "group flex cursor-pointer items-center justify-center"
        : ["btn btn-ghost btn-square transition-transform", active && "bg-primary/8"],
    ]}
    style:width={rem(size + 16)}
    style:height={rem(size + 16)}
    style:transform={magnify === 1 ? undefined : `scale(${magnify})`}
    title={running ? undefined : group.name}
    aria-label={group.name}
    aria-haspopup="menu"
    onclick={activate}
    onauxclick={e => {
      if (e.button === 1) {
        e.preventDefault()
        launch()
      }
    }}
    oncontextmenu={e => {
      dismissPreview()
      contextMenu.show(e, menuItems())
    }}
    onmouseenter={hover}
    onmouseleave={closePreview}
  >
    {#if icon}
      <img
        src={icon}
        alt=""
        draggable="false"
        class={[mac && "transition group-hover:brightness-125"]}
        style:width={rem(size)}
        style:height={rem(size)}
      />
    {:else}
      <span
        class={["text-base-content/70", mac && "transition group-hover:brightness-125"]}
        style:width={rem(size)}
        style:height={rem(size)}
      >
        <Icon icon="lucide:app-window" class="size-full" />
      </span>
    {/if}

    {#if running}
      <span
        class={[
          "absolute left-1/2 h-1 -translate-x-1/2 rounded-full transition-all",
          edge === "top" ? "top-0.5" : "bottom-0.5",
          active ? "w-4 bg-primary" : "w-1.5 bg-base-content/50",
        ]}
      ></span>
    {/if}
  </button>

  {#if media}
    <div class="relative z-10 flex items-stretch self-stretch" data-still>
      {#if !nowPlaying.folded}
        <div class="grid" transition:reveal>
          <div class="min-w-0 overflow-hidden">
            <div class="grid h-full w-max items-center pr-0.5" bind:clientWidth={contentWidth}>
              <Popover
                class={clearBar(edge === "top" ? "bottom" : "top")}
                label={m.dock_now_playing()}
                placement={edge === "top" ? "bottom" : "top"}
                width="w-80"
                bind:open={cardOpen}
              >
                {#snippet trigger(p)}
                  <button
                    {...p}
                    type="button"
                    class={[
                      "col-start-1 row-start-1 min-w-52 max-w-68 cursor-pointer truncate rounded-field",
                      "px-1 text-left text-xs text-base-content/70 transition-colors duration-140",
                      "hover:text-base-content",
                      controlsShown && "under-controls",
                    ]}
                    title={media.title}
                  >
                    {media.title}
                  </button>
                {/snippet}

                <NowPlayingCard {spectrum} />
              </Popover>

              <div
                class={[
                  "relative col-start-1 row-start-1 flex items-center gap-0.5 self-stretch justify-self-end",
                  "transition-opacity duration-150",
                  controlsShown ? "opacity-100" : "pointer-events-none opacity-0",
                ]}
              >
                <IconButton
                  icon="lucide:skip-back"
                  label={m.dock_media_previous()}
                  size="xs"
                  iconClass="size-3.5"
                  class={[barFill(false)]}
                  onclick={() => nowPlaying.send("previous")}
                />

                <IconButton
                  icon={media.playing ? "lucide:pause" : "lucide:play"}
                  label={media.playing ? m.dock_media_pause() : m.dock_media_play()}
                  size="xs"
                  iconClass="size-3.5"
                  class={[barFill(false)]}
                  onclick={() => nowPlaying.send("playpause")}
                />

                <IconButton
                  icon="lucide:skip-forward"
                  label={m.dock_media_next()}
                  size="xs"
                  iconClass="size-3.5"
                  class={[barFill(false)]}
                  onclick={() => nowPlaying.send("next")}
                />
              </div>
            </div>
          </div>
        </div>
      {/if}

      {#if controlsShown && nowPlaying.timeline}
        <div
          role="slider"
          tabindex="0"
          aria-label={m.dock_media_seek()}
          aria-valuemin={0}
          aria-valuemax={Math.round(nowPlaying.duration / 1000)}
          aria-valuenow={Math.round((seekFraction * nowPlaying.duration) / 1000)}
          aria-valuetext={timeAt(seekFraction)}
          class="group/seek absolute bottom-0 left-1 flex h-2 cursor-pointer touch-none items-end rounded-full pb-0.5"
          style:right={rem(toggleWidth + 4)}
          transition:fade={{ duration: motion(CONTROLS_FADE) }}
          bind:this={seekBar}
          onpointerdown={e => {
            if (e.button !== 0) {
              return
            }

            e.currentTarget.setPointerCapture(e.pointerId)
            scrub = fractionAt(e.currentTarget, e.clientX)
          }}
          onpointermove={e => {
            hoverAt = fractionAt(e.currentTarget, e.clientX)

            if (scrub !== null) {
              scrub = hoverAt
            }
          }}
          onpointerleave={() => (hoverAt = null)}
          onpointerup={e => {
            if (scrub === null) {
              return
            }

            nowPlaying.seek(fractionAt(e.currentTarget, e.clientX) * nowPlaying.duration)
            scrub = null
          }}
          onlostpointercapture={() => (scrub = null)}
          onfocus={e => (seekFocused = e.currentTarget.matches(":focus-visible"))}
          onblur={() => (seekFocused = false)}
          onkeydown={seekKey}
        >
          <div
            class={[
              "w-full overflow-hidden rounded-full bg-base-content/15 transition-all duration-150",
              scrub === null ? "h-0.5 group-hover/seek:h-1" : "h-1",
            ]}
          >
            <div class="h-full rounded-full bg-primary" style:width={`${seekFraction * 100}%`}></div>
          </div>
        </div>
      {/if}

      <button
        type="button"
        class={[
          "my-0.5 ml-0.5 flex w-6 shrink-0 cursor-pointer items-center justify-center rounded-field",
          "text-base-content/50 transition-colors duration-140 hover:text-base-content",
        ]}
        aria-label={nowPlaying.folded ? m.dock_media_expand() : m.dock_media_collapse()}
        aria-expanded={!nowPlaying.folded}
        title={nowPlaying.folded ? m.dock_media_expand() : m.dock_media_collapse()}
        bind:clientWidth={toggleWidth}
        onclick={nowPlaying.toggleFolded}
      >
        <Icon icon={nowPlaying.folded ? "lucide:chevron-right" : "lucide:chevron-left"} class="size-3.5" />
      </button>
    </div>
  {/if}
</div>

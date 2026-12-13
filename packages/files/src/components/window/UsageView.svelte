<script module lang="ts">
  import type { Usage as Tree } from "../../native"

  type Analysis = { token: number; root: Tree; at: Date }

  const analyses = new Map<string, Analysis>()
</script>

<script lang="ts">
  import { currentLocale } from "@eris/core/store/locale.ts"
  import { m } from "@eris/i18n/messages.js"
  import { motion } from "@eris/ui/motion.ts"
  import Icon from "@iconify/svelte"
  import { listen } from "@tauri-apps/api/event"
  import { untrack } from "svelte"
  import { cubicOut } from "svelte/easing"
  import { Tween } from "svelte/motion"
  import { formatBytes } from "../../format"
  import { joinPath } from "../../locations"
  import {
    randomToken,
    type Usage,
    usageForget,
    usageScan,
    usageTree,
  } from "../../native"
  import type { ContextMenuRequest } from "../kit/context.svelte"

  type Segment = {
    key: string
    trail: string[]
    node: Usage
    from: number
    to: number
    tone: number
    depth: number
  }

  type Origin = { from: number; to: number; depth: number }

  let {
    path,
    expected = 0,
    onmenu,
    onreveal,
  }: {
    path: string
    expected?: number
    onmenu: (request: ContextMenuRequest) => void
    onreveal: (location: string, select: string | null) => void
  } = $props()

  const RINGS = 4
  const INNER = 52
  const OUTER = 158
  const UNFOLD_MS = 200
  const STAGGER = 0.12
  const TONES = [250, 25, 150, 310, 80, 195, 350, 120].map(
    hue => `oklch(0.68 0.14 ${hue})`,
  )

  const previous = untrack(() => analyses.get(path))

  let token = previous?.token ?? randomToken()

  let phase = $state<"idle" | "scanning" | "ready" | "failed">(previous ? "ready" : "idle")
  let scanned = $state({ files: 0, bytes: 0 })
  let root = $state<Usage | null>(previous?.root ?? null)
  let current = $state<Usage | null>(previous?.root ?? null)
  let analyzedAt = $state<Date | null>(previous?.at ?? null)
  let trail = $state<string[]>([])
  let hovered = $state<Segment | null>(null)

  const locale = $derived(currentLocale())
  const count = $derived(new Intl.NumberFormat(locale))
  const percent = $derived(new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }))

  const point = (radius: number, angle: number) =>
    `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`

  const arc = (inner: number, outer: number, from: number, to: number) => {
    const span = Math.min(to - from, Math.PI * 2 - 0.0001)
    const end = from + span
    const large = span > Math.PI ? 1 : 0

    return [
      `M ${point(outer, from)}`,
      `A ${outer} ${outer} 0 ${large} 1 ${point(outer, end)}`,
      `L ${point(inner, end)}`,
      `A ${inner} ${inner} 0 ${large} 0 ${point(inner, from)}`,
      "Z",
    ].join(" ")
  }

  const ring = (depth: number) => {
    const width = (OUTER - INNER) / RINGS

    return [INNER + width * (depth - 1) + 1, INNER + width * depth]
  }

  const progress = new Tween(0)

  let zoom = $state<Origin | null>(null)
  let zoomFrom: Origin | null = null

  const play = (origin: Origin | null) => {
    zoom = origin
    progress.set(0, { duration: 0 })
    progress.set(1, { duration: motion(UNFOLD_MS) })
  }

  const clamp = (value: number) => Math.min(1, Math.max(0, value))

  const lerp = (from: number, to: number, t: number) => from + (to - from) * t

  const unfolded = (segment: Segment) => {
    const t = cubicOut(
      clamp((progress.current - (segment.depth - 1) * STAGGER) / (1 - (RINGS - 1) * STAGGER)),
    )
    const [inner, outer] = ring(segment.depth)

    return {
      d: arc(inner, lerp(inner, outer, t), segment.from * t, segment.to * t),
      level: segment.depth,
    }
  }

  const zoomed = (segment: Segment, origin: Origin) => {
    const t = cubicOut(progress.current)
    const squeeze = (angle: number) =>
      lerp(origin.from + ((origin.to - origin.from) * angle) / (Math.PI * 2), angle, t)
    const level = segment.depth + origin.depth * (1 - t)
    const [inner, outer] = ring(level)

    return {
      d: arc(inner, outer, squeeze(segment.from), squeeze(segment.to)),
      level,
    }
  }

  const shape = (segment: Segment) =>
    zoom ? zoomed(segment, zoom) : unfolded(segment)

  const segments = $derived.by(() => {
    const found: Segment[] = []

    const place = (node: Usage, at: string[], from: number, to: number, depth: number, tone: number) => {
      if (depth > RINGS || node.size === 0) {
        return
      }

      let start = from

      node.children.forEach((child, index) => {
        const span = ((to - from) * child.size) / node.size
        const childTone = depth === 1 ? index : tone
        const childTrail = [...at, child.name]

        if (span > 0.01) {
          found.push({
            key: childTrail.join("/"),
            trail: childTrail,
            node: child,
            from: start,
            to: start + span,
            tone: childTone,
            depth,
          })
          place(child, childTrail, start, start + span, depth + 1, childTone)
        }

        start += span
      })
    }

    if (current) {
      place(current, trail, 0, Math.PI * 2, 1, 0)
    }

    return found
  })

  const focus = $derived(hovered?.node ?? current)

  const open = (next: string[], origin: Origin | null = null) => {
    hovered = null
    zoomFrom = origin
    trail = next
  }

  const dive = (next: string[]) => {
    const key = next.join("/")
    const segment = segments.find(found => found.key === key)

    open(next, segment ? { from: segment.from, to: segment.to, depth: segment.depth } : null)
  }

  const locate = (names: string[]) => names.reduce((dir, name) => joinPath(dir, name), path)

  const menu = (e: MouseEvent, names: string[], folder: boolean) => {
    e.preventDefault()
    e.stopPropagation()

    const target = locate(names)

    onmenu({
      x: e.clientX,
      y: e.clientY,
      placement: "down",
      items: [
        {
          label: m.files_usage_open_location(),
          icon: "lucide:folder-open",
          action: () =>
            folder ? onreveal(target, null) : onreveal(locate(names.slice(0, -1)), target),
        },
      ],
    })
  }

  $effect(() => {
    const stop = listen<{ token: number; files: number; bytes: number }>("usage-progress", e => {
      if (e.payload.token === token) {
        scanned = { files: e.payload.files, bytes: e.payload.bytes }
      }
    })

    return () => {
      stop.then(unlisten => unlisten())

      if (analyses.get(path)?.token !== token) {
        usageForget(token).catch(() => undefined)
      }
    }
  })

  const analyze = () => {
    const stale = analyses.get(path)

    if (stale) {
      analyses.delete(path)
      usageForget(stale.token).catch(() => undefined)
    }

    token = randomToken()
    phase = "scanning"
    scanned = { files: 0, bytes: 0 }
    trail = []

    const scanning = token

    usageScan(path, scanning)
      .then(found => {
        if (!found || scanning !== token) {
          return
        }

        const at = new Date()

        analyses.set(path, { token: scanning, root: found, at })
        root = found
        current = found
        analyzedAt = at
        phase = "ready"
      })
      .catch(() => {
        if (scanning === token) {
          phase = "failed"
        }
      })
  }

  const dates = $derived(new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }))

  $effect(() => {
    const wanted = trail

    if (!root) {
      return
    }

    if (wanted.length === 0) {
      current = root
      untrack(() => play(null))

      return
    }

    usageTree(token, wanted)
      .then(found => {
        if (found && trail === wanted) {
          current = found
          play(zoomFrom)
        }
      })
      .catch(() => undefined)
  })
</script>

{#if phase === "idle"}
  <div class="flex flex-col items-center gap-3 py-16 text-sm">
    <span class="text-base-content/60">{m.files_usage_none()}</span>

    <button type="button" class="btn btn-primary btn-sm" onclick={analyze}>
      {m.files_usage_analyze()}
    </button>
  </div>
{:else if phase === "scanning"}
  <div class="flex flex-col items-center gap-3 py-16 text-sm">
    <span class="font-medium">{m.files_usage_scanning()}</span>

    {#if expected > 0}
      <progress class="progress progress-primary w-64" value={scanned.bytes} max={expected}></progress>
    {:else}
      <progress class="progress progress-primary w-64"></progress>
    {/if}

    <span class="text-base-content/60 tabular-nums">
      {m.files_usage_counted({ files: count.format(scanned.files), size: formatBytes(scanned.bytes, locale) })}
    </span>
  </div>
{:else if phase === "failed" || !current}
  <div
    class="flex flex-col items-center gap-2 py-16 text-sm text-base-content/60"
  >
    <Icon icon="lucide:circle-alert" class="size-6" />
    {m.files_usage_failed()}

    <button type="button" class="btn btn-sm" onclick={analyze}>
      {m.files_usage_analyze()}
    </button>
  </div>
{:else}
  <div class="flex flex-wrap items-center justify-end gap-2 text-xs text-base-content/60">
    {#if analyzedAt}
      <span>{m.files_usage_analyzed_at({ time: dates.format(analyzedAt) })}</span>
    {/if}

    <button type="button" class="btn btn-ghost btn-xs" onclick={analyze}>
      <Icon icon="lucide:refresh-cw" class="size-3.5" />
      {m.files_usage_reanalyze()}
    </button>
  </div>

  <nav
    class="flex flex-wrap items-center gap-0.5 text-sm"
    aria-label={m.files_usage_location()}
  >
    <button
      type="button"
      class="btn btn-ghost btn-xs"
      disabled={trail.length === 0}
      onclick={() => open([])}
    >
      {root?.name}
    </button>

    {#each trail as name, index (index)}
      <Icon icon="lucide:chevron-right" class="size-3.5 text-base-content/40" />
      <button
        type="button"
        class="btn btn-ghost btn-xs"
        disabled={index === trail.length - 1}
        onclick={() => open(trail.slice(0, index + 1))}
      >
        {name}
      </button>
    {/each}
  </nav>

  <div class="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
    <svg
      viewBox="-160 -160 320 320"
      class="size-80 shrink-0 sm:sticky sm:top-0"
      role="img"
      aria-label={m.files_usage_chart()}
    >
      {#each segments as segment (segment.key)}
        {@const { d, level } = shape(segment)}
        <path
          {d}
          fill={TONES[segment.tone % TONES.length]}
          fill-opacity={hovered?.key === segment.key ? 1 : Math.max(0, 0.95 - level * 0.17)}
          stroke="var(--color-base-100)"
          stroke-width="1"
          class={segment.node.folder ? "cursor-pointer" : ""}
          aria-hidden="true"
          onmouseenter={() => (hovered = segment)}
          onmouseleave={() => (hovered = null)}
          onclick={() => segment.node.folder && dive(segment.trail)}
          oncontextmenu={e => menu(e, segment.trail, segment.node.folder)}
        />
      {/each}

      <circle
        r={INNER - 2}
        fill="var(--color-base-200)"
        class={trail.length > 0 ? "cursor-pointer" : ""}
        aria-hidden="true"
        onclick={() => trail.length > 0 && open(trail.slice(0, -1))}
      />

      <text text-anchor="middle" y="-4" class="fill-base-content text-xs font-semibold">
        {(focus?.name ?? "").slice(0, 18)}
      </text>
      <text text-anchor="middle" y="14" class="fill-base-content/60 text-xs tabular-nums">
        {formatBytes(focus?.size ?? 0, locale)}
      </text>
    </svg>

    <ul class="flex min-w-0 flex-1 flex-col gap-0.5">
      {#each current.children as child, index (child.name)}
        <li>
          <button
            type="button"
            class={[
              "flex w-full cursor-pointer flex-col gap-1 rounded-field px-2 py-1.5",
              "text-left hover:bg-base-content/5 disabled:cursor-default",
            ]}
            disabled={!child.folder}
            onclick={() => dive([...trail, child.name])}
            oncontextmenu={e => menu(e, [...trail, child.name], child.folder)}
          >
            <span class="flex items-center gap-2 text-sm">
              <span
                class="size-2.5 shrink-0 rounded-full"
                style:background-color={TONES[index % TONES.length]}
              ></span>
              <span class="min-w-0 flex-1 truncate">{child.name}</span>
              <span class="text-base-content/60 tabular-nums">{formatBytes(child.size, locale)}</span>
            </span>

            <progress class="progress h-1 w-full" value={child.size} max={current.size}></progress>

            <span class="flex gap-3 text-xs text-base-content/50 tabular-nums">
              <span>{percent.format(current.size ? child.size / current.size : 0)}</span>
              <span>{m.files_usage_files({ count: count.format(child.files) })}</span>
            </span>
          </button>
        </li>
      {/each}

      {#if current.rest > 0}
        <li class="flex items-center gap-2 px-2 py-1.5 text-sm text-base-content/60">
          <span class="size-2.5 shrink-0 rounded-full bg-base-content/20"></span>
          <span class="min-w-0 flex-1 truncate">{m.files_usage_rest()}</span>
          <span class="tabular-nums">{formatBytes(current.rest, locale)}</span>
        </li>
      {/if}
    </ul>
  </div>
{/if}

<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import Popover, { type Placement } from "@atrix/ui/Popover.svelte"
  import Segmented from "@atrix/ui/Segmented.svelte"
  import Icon from "@iconify/svelte"
  import type { Editor } from "#lib/edit/editor.svelte.ts"
  import { SIZE_LABELS, ZONE_LABELS } from "#lib/edit/labels.ts"
  import type { ShellZone, ShellZoneId, ShellZoneSize } from "#lib/settings/index.ts"
  import BarGroup from "./BarGroup.svelte"
  import type { DockLayout } from "./layout.svelte"
  import { rem } from "./rem.svelte"
  import type { TrayStatus } from "./tray/status.svelte"
  import { type BarId, canPlace, type Target, visibleItems, ZONE_SIZES, ZONES } from "./zones"

  type Props = {
    layout: DockLayout
    status: TrayStatus
    editor?: Editor
  }

  let { layout, status, editor }: Props = $props()

  const COMPACT_BELOW = 40

  const JUSTIFY: Record<ShellZoneId, string> = {
    start: "justify-start",
    center: "justify-center",
    end: "justify-end",
  }

  const PLACEMENTS: Record<"top" | "bottom", Record<ShellZoneId, Placement>> = {
    top: { start: "bottom-start", center: "bottom", end: "bottom-end" },
    bottom: { start: "top-start", center: "top", end: "top-end" },
  }

  const HEAD_SIDES: Record<ShellZoneId, string> = {
    start: "left-1",
    center: "left-1/2 -translate-x-1/2",
    end: "right-1",
  }

  const HEAD_PLACEMENTS: Record<"top" | "bottom", Placement> = {
    top: "bottom",
    bottom: "top",
  }

  const device = $derived(layout.device)

  const bar = $derived<BarId>(layout.surface === "topbar" ? "top" : "dock")

  const gap = $derived(layout.islands ? device.dockIslandGap : 8)

  const zones = $state<Partial<Record<ShellZoneId, HTMLElement>>>({})

  const grows = (id: ShellZoneId) =>
    !layout.mac && (layout.centered ? id !== "center" : id === "center")

  const compactOf = (zone: ShellZone) =>
    zone.size === "compact" ||
    (zone.size === "auto" && layout.contentHeight < COMPACT_BELOW)

  const groupHint = (id: ShellZoneId) => {
    const hint = editor?.hint

    return hint && hint !== "palette" && "at" in hint && hint.bar === bar && hint.zone === id
      ? hint.at
      : null
  }

  const targetAt = (id: ShellZoneId, node: HTMLElement, x: number): Target => {
    const zone = layout.bar[id]
    const groups = [...node.querySelectorAll<HTMLElement>("[data-group]")]

    for (const group of groups) {
      const box = group.getBoundingClientRect()

      if (x < box.left || x > box.right) {
        continue
      }

      const at = Number(group.dataset.group)
      const next = [...group.querySelectorAll<HTMLElement>("[data-index]")].find(item => {
        const rect = item.getBoundingClientRect()

        return x < rect.left + rect.width / 2
      })

      return {
        bar,
        zone: id,
        group: at,
        index: next ? Number(next.dataset.index) : zone.groups[at].items.length,
      }
    }

    const after = groups.findIndex(group => x < group.getBoundingClientRect().left)

    return {
      bar,
      zone: id,
      at: after < 0 ? zone.groups.length : Number(groups[after].dataset.group),
    }
  }

  const over = (e: DragEvent, id: ShellZoneId) => {
    const drag = editor?.drag
    const node = zones[id]

    if (!editor || !drag || !node || !canPlace(drag.entry.kind, bar)) {
      return
    }

    e.preventDefault()

    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "move"
    }

    editor.hint = targetAt(id, node, e.clientX)
  }

  const leave = (e: DragEvent, id: ShellZoneId) => {
    const node = zones[id]
    const inside = e.relatedTarget instanceof Node && node?.parentElement?.contains(e.relatedTarget)

    if (editor && !inside && editor.hint !== "palette" && editor.hint?.zone === id) {
      editor.hint = null
    }
  }

  const ALIGNS = $derived(ZONES.map(value => ({ id: value, label: ZONE_LABELS[value]() })))

  const SIZES = $derived(
    ZONE_SIZES.map((value: ShellZoneSize) => ({ id: value, label: SIZE_LABELS[value]() })),
  )
</script>

{#snippet zoneHead(id: ShellZoneId, zone: ShellZone)}
  {@const label = ZONE_LABELS[id]()}

  <div
    class={[
      "absolute z-30 flex items-center gap-0.5 rounded-field",
      HEAD_SIDES[zone.align],
      "border border-base-300 bg-raised px-1.5 py-0.5 shadow-sm",
      layout.edge === "top" ? "top-full mt-2" : "bottom-full mb-2",
    ]}
  >
    <span class="px-1 text-xs whitespace-nowrap text-base-content/70">{label}</span>

    <Popover label={m.dock_edit_zone_options({ zone: label })} placement={HEAD_PLACEMENTS[layout.edge]} width="w-80">
      {#snippet trigger(p)}
        <button
          {...p}
          type="button"
          class="btn btn-ghost btn-xs btn-square"
          aria-label={m.dock_edit_zone_options({ zone: label })}
          title={m.dock_edit_zone_options({ zone: label })}
        >
          <Icon icon="lucide:sliders-horizontal" class="size-3.5" />
        </button>
      {/snippet}

      <div class="flex flex-col gap-3 p-3 text-sm">
        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-medium text-base-content/60">{m.dock_edit_align()}</span>

          <Segmented
            items={ALIGNS}
            value={zone.align}
            label={m.dock_edit_align()}
            onpick={align => editor?.setZone(bar, id, { align })}
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-medium text-base-content/60">{m.dock_edit_size()}</span>

          <Segmented
            items={SIZES}
            value={zone.size}
            label={m.dock_edit_size()}
            onpick={size => editor?.setZone(bar, id, { size })}
          />
        </div>
      </div>
    </Popover>
  </div>
{/snippet}

{#each ZONES as id (id)}
  {@const zone = layout.bar[id]}
  {@const boundary = groupHint(id)}
  {@const shownGroups = zone.groups.flatMap((group, at) => {
    const items = visibleItems(group, device)

    return items.length > 0 ? [{ group, at, items }] : []
  })}

  <fieldset
    class={[
      "relative flex h-full min-w-0 items-center transition-colors duration-140",
      grows(id) ? "flex-1 basis-0" : "shrink-0",
      JUSTIFY[zone.align],
      editor && "rounded-field bg-primary/4 ring-1 ring-primary/30",
      editor && shownGroups.length === 0 && "min-w-24",
    ]}
    ondragover={e => over(e, id)}
    ondragleave={e => leave(e, id)}
    ondrop={e => {
      e.preventDefault()
      editor?.dropOn()
    }}
  >
    {#if editor}
      {@render zoneHead(id, zone)}
    {/if}

    <div
      bind:this={zones[id]}
      class="relative flex h-full shrink-0 items-center"
      style:gap={rem(gap)}
      bind:clientWidth={layout.zoneWidth[id]}
    >
      {#each shownGroups as { group, at, items }, shown (group.id)}
        {#snippet barGroup()}
          <BarGroup
            {items}
            {layout}
            {status}
            compact={compactOf(zone)}
            placement={PLACEMENTS[layout.edge][id]}
            {editor}
            {bar}
            zone={id}
            {group}
            {at}
          />
        {/snippet}

        {#if editor}
          {@const before = boundary === at}
          {@const after = shown === shownGroups.length - 1 && boundary !== null && boundary > at}

          <div class="relative flex h-full items-center">
            {#if before || after}
              <span
                class={[
                  "pointer-events-none absolute inset-y-1 z-10 w-0.5 rounded-full bg-primary",
                  before ? "-left-1.5" : "-right-1.5",
                ]}
              ></span>
            {/if}

            {@render barGroup()}
          </div>
        {:else}
          {@render barGroup()}
        {/if}
      {/each}

      {#if editor && shownGroups.length === 0}
        <span
          class={[
            "flex h-3/4 items-center rounded-field border border-dashed px-3 text-xs whitespace-nowrap",
            boundary !== null ? "border-primary bg-primary/8 text-primary" : "border-base-content/20 text-base-content/50",
          ]}
        >
          {m.dock_edit_drop_here()}
        </span>
      {/if}
    </div>
  </fieldset>
{/each}

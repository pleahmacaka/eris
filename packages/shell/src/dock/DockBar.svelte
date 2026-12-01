<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { contextMenu } from "@atrix/ui/contextMenu.svelte.ts"
  import type { Editor } from "#lib/edit/editor.svelte.ts"
  import BarZones from "./BarZones.svelte"
  import type { DockLayout } from "./layout.svelte"
  import { rem } from "./rem.svelte"
  import { barMenu } from "./tray/menus"
  import type { TrayStatus } from "./tray/status.svelte"
  import { visibleItems } from "./zones"

  type Props = {
    layout: DockLayout
    status: TrayStatus
    editor?: Editor
  }

  let { layout, status, editor }: Props = $props()

  const top = $derived(layout.edge === "top")

  const desktopCorner = $derived(
    !layout.mac &&
      layout.bar.end.groups.flatMap(group => visibleItems(group, layout.device)).at(-1)?.kind ===
        "desktop",
  )

  const band = $derived.by(() => {
    if (layout.mac) {
      return layout.islands
        ? "justify-center"
        : "justify-center rounded-box border border-base-300 bg-base-100"
    }

    return [
      layout.islands ? "bg-base-200" : "bg-base-100",
      "border-base-300",
      top ? "border-b" : "border-t",
    ]
  })
</script>

<div
  class={[
    "relative flex h-full flex-col select-none",
    top ? "justify-start" : "justify-end",
    layout.mac && "items-center",
  ]}
>
  {#if !editor && (layout.collapsed || layout.dockHidden)}
    <div class="size-full" aria-hidden="true"></div>
  {:else}
    <nav
      class={[
        "dock-edge flex shrink-0 items-center gap-2 transition",
        desktopCorner ? "pr-0 pl-2" : "px-2",
        band,
        layout.hiding && ["opacity-0", top ? "-translate-y-full" : "translate-y-full"],
      ]}
      style:height={rem(layout.barHeight)}
      style:width={layout.mac ? rem(layout.dockWidth) : undefined}
      aria-label={m.dock_dock()}
      bind:offsetWidth={layout.navWidth}
      oncontextmenu={e =>
        editor ? e.preventDefault() : contextMenu.show(e, barMenu(layout.device.showSettingsButton))}
    >
      <BarZones {layout} {status} {editor} />
    </nav>
  {/if}
</div>

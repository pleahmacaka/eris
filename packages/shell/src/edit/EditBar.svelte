<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import IconButton from "@atrix/ui/IconButton.svelte"
  import Select from "@atrix/ui/Select.svelte"
  import Icon from "@iconify/svelte"
  import type { DockLayout } from "#lib/dock/layout.svelte.ts"
  import { rem } from "#lib/dock/rem.svelte.ts"
  import { listMonitors, type MonitorInfo } from "#lib/native/windows.js"
  import DockOptions from "./DockOptions.svelte"
  import { stopEdit } from "./edit.svelte"
  import type { Editor } from "./editor.svelte"
  import Palette from "./Palette.svelte"

  let { editor, layout }: { editor: Editor; layout: DockLayout } = $props()

  const AUTO = ""

  const LIFT = 64

  let monitors = $state<MonitorInfo[]>([])

  let paletteOpen = $state(true)

  const device = $derived(editor.device)

  const top = $derived(layout.edge === "top")

  const offset = $derived(rem(layout.barHeight + LIFT))

  const displays = $derived([
    { value: AUTO, label: m.dock_edit_display_auto() },
    ...monitors.map((entry, index) => ({
      value: entry.id,
      label: m.dock_edit_display({ index: index + 1, width: entry.width, height: entry.height }),
      detail: entry.primary ? m.dock_edit_display_primary() : undefined,
    })),
  ])

  $effect(() => {
    listMonitors()
      .then(list => {
        monitors = list
      })
      .catch(() => undefined)
  })
</script>

<section
  class={[
    "fixed left-1/2 z-40 flex w-max max-w-5xl -translate-x-1/2 flex-col gap-2",
    "rounded-box border border-base-300 bg-raised p-2 shadow-lg",
    "dark:border-base-content/16 dark:shadow-black/60",
  ]}
  style:bottom={top ? undefined : offset}
  style:top={top ? offset : undefined}
  aria-label={m.dock_edit_title()}
>
  <header class="flex flex-wrap items-center gap-2 px-1">
    <Icon icon="lucide:layout-template" class="size-4 shrink-0 text-primary" />

    <h2 class="text-sm font-medium whitespace-nowrap">{m.dock_edit_title()}</h2>

    <span class="min-w-0 flex-1 truncate text-xs text-base-content/60">{m.dock_edit_drag_hint()}</span>

    <label class="flex cursor-pointer items-center gap-2 text-xs whitespace-nowrap">
      {m.dock_top_bar()}
      <input
        type="checkbox"
        class="toggle toggle-primary toggle-xs"
        checked={device.topBar}
        onchange={e => editor.setTopBar(e.currentTarget.checked)}
      />
    </label>

    {#if monitors.length > 1}
      <Select
        class="select-sm w-56"
        label={m.dock_edit_display_label()}
        options={displays}
        value={device.dockMonitor ?? AUTO}
        onchange={value => editor.setMonitor(value || null)}
      />

      {#if device.dockMonitor}
        <label class="flex cursor-pointer items-center gap-2 text-xs whitespace-nowrap">
          {m.dock_edit_separate()}
          <input
            type="checkbox"
            class="toggle toggle-primary toggle-xs"
            checked={editor.separate}
            onchange={e => editor.setSeparate(e.currentTarget.checked)}
          />
        </label>
      {/if}
    {/if}

    <DockOptions {editor} placement={top ? "bottom-end" : "top-end"} />

    <div class="flex items-center">
      <IconButton
        icon="lucide:undo-2"
        label={m.dock_edit_undo()}
        title={m.dock_edit_undo_hint()}
        disabled={editor.past.length === 0}
        onclick={editor.undo}
      />

      <IconButton
        icon="lucide:redo-2"
        label={m.dock_edit_redo()}
        title={m.dock_edit_redo_hint()}
        disabled={editor.future.length === 0}
        onclick={editor.redo}
      />

      <IconButton icon="lucide:rotate-ccw" label={m.dock_edit_reset()} onclick={editor.reset} />

      <IconButton
        icon="lucide:shapes"
        label={paletteOpen ? m.dock_edit_hide_palette() : m.dock_edit_show_palette()}
        aria-expanded={paletteOpen}
        class={[paletteOpen && "bg-primary/8 text-primary"]}
        onclick={() => {
          paletteOpen = !paletteOpen
        }}
      />
    </div>

    <button type="button" class="btn btn-primary btn-sm" onclick={stopEdit}>
      {m.dock_edit_done()}
    </button>
  </header>

  {#if paletteOpen}
    <div class="rounded-field bg-base-200 p-1">
      <Palette {editor} />
    </div>
  {/if}
</section>

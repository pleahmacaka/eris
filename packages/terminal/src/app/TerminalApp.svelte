<script lang="ts">
import { openDesktopSettings } from "@eris/core/components.ts"
import { settings } from "@eris/core/store/settings.svelte.ts"
import { m } from "@eris/i18n/messages.js"
import { contextMenu } from "@eris/ui/contextMenu.svelte.ts"
import { motion } from "@eris/ui/motion.ts"
import { trackPointer } from "@eris/ui/pointer.ts"
import ResizeHandle from "@eris/ui/ResizeHandle.svelte"
import { invoke } from "@tauri-apps/api/core"
import { slide } from "svelte/transition"
import { acceptTabs } from "./drag.svelte"
import { sessionShortcut } from "./keys"
import { newTerminalMenu } from "./NewTab.svelte"
import PaneArea from "./PaneArea.svelte"
import { prefs, TABS_WIDTH } from "./prefs.svelte"
import SideTools from "./SideTools.svelte"
import TabStrip from "./TabStrip.svelte"
import TitleBar from "./TitleBar.svelte"
import { adoptTab, loadShells, openTab } from "./tabs.svelte"
import { newWindow, takeIntent } from "./windows"

const shortcut = (e: KeyboardEvent) => {
  if (sessionShortcut(e)) {
    return true
  }

  const ctrl = e.ctrlKey && !e.altKey && !e.metaKey

  if (ctrl && e.code === "Comma") {
    openDesktopSettings("terminal").catch(() => undefined)

    return true
  }

  if (ctrl && e.shiftKey && e.code === "KeyN") {
    newWindow()

    return true
  }

  return false
}

const onkeydowncapture = (e: KeyboardEvent) => {
  if (shortcut(e)) {
    e.preventDefault()
    e.stopPropagation()
  }
}

// the terminal window has no backdrop setting of its own; it follows the Eris window effect
$effect(() => {
  invoke("window_backdrop", { glass: settings.effect !== "none" }).catch(() => undefined)
})

$effect(() => {
  Promise.all([loadShells(), takeIntent()]).then(([, intent]) => {
    if (intent.handoff) {
      adoptTab(intent.handoff)
    } else {
      openTab({ cwd: intent.cwd })
    }
  })
})

$effect(() => acceptTabs(adoptTab))

const blank = (e: MouseEvent) =>
  e.target instanceof Element &&
  !e.target.closest("[data-tab], button, input, [data-tauri-drag-region]")

const resizeTabs = (e: PointerEvent & { currentTarget: HTMLElement }) => {
  const rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  )
  const left = e.currentTarget.parentElement?.getBoundingClientRect().left ?? 0

  trackPointer(e, p => {
    const width = (p.clientX - left) / rem

    prefs.tabsWidth = Math.min(TABS_WIDTH.max, Math.max(TABS_WIDTH.min, width))
  })
}
</script>

<svelte:window {onkeydowncapture} />

<div class="window-frame flex h-dvh flex-col bg-base-200" data-frame>
  {#if !prefs.sideTabs}
    <TitleBar />
  {/if}
  <div class="flex min-h-0 flex-1">
    {#if prefs.sideTabs && !prefs.tabsCollapsed}
      <aside
        class="flex shrink-0 flex-col gap-1 p-2"
        style:width="{prefs.tabsWidth}rem"
        ondblclick={e => blank(e) && openTab()}
        oncontextmenu={e => blank(e) && contextMenu.show(e, [newTerminalMenu()])}
        transition:slide={{ axis: "x", duration: motion(160) }}
      >
        <div class="flex h-10 shrink-0 items-center gap-1" data-tauri-drag-region>
          <SideTools />
        </div>
        <TabStrip vertical />
      </aside>
      <ResizeHandle
        label={m.terminal_tabs_resize()}
        onpointerdown={resizeTabs}
        ondblclick={() => (prefs.tabsWidth = TABS_WIDTH.base)}
      />
    {/if}
    <div
      class={[
        "flex min-h-0 flex-1 flex-col overflow-hidden bg-base-100",
        !prefs.sideTabs && "mx-2 mb-2 rounded-box",
        prefs.sideTabs && !prefs.tabsCollapsed && "rounded-s-box",
      ]}
    >
      {#if prefs.sideTabs}
        <TitleBar />
      {/if}
      <PaneArea />
    </div>
  </div>
</div>


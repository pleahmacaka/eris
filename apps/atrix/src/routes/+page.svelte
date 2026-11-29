<script lang="ts">
import "@atrix/host/launcher/mainWindow.ts"
import CallDock from "@atrix/ai/chat/CallDock.svelte"
import SelectionReply from "@atrix/ai/chat/SelectionReply.svelte"
import SettingsDialog from "@atrix/ai/settings/SettingsDialog.svelte"
import Palette from "@atrix/ai/workspace/Palette.svelte"
import Sidebar from "@atrix/ai/workspace/Sidebar.svelte"
import Workspace from "@atrix/ai/workspace/Workspace.svelte"
import { logFailure } from "@atrix/core/logging.ts"
import { desktop, platform } from "@atrix/core/platform.ts"
import { settings } from "@atrix/core/store/settings.svelte.ts"
import { floating, floatNew, SIDEBAR } from "@atrix/host/p2p/float.svelte.ts"
import { onNewChatFloat } from "@atrix/host/store/drag.ts"
import { nav } from "@atrix/host/store/nav.svelte.ts"
import { RAIL_REM, shell } from "@atrix/host/store/shell.svelte.ts"
import { handleShortcut } from "@atrix/host/store/shortcuts.ts"
import { m } from "@atrix/i18n/messages.js"
import ContextMenu from "@atrix/ui/ContextMenu.svelte"
import { handleContextMenu } from "@atrix/ui/contextMenu.svelte.ts"
import { trackPointer } from "@atrix/ui/pointer.ts"
import ResizeHandle from "@atrix/ui/ResizeHandle.svelte"
import { tick } from "svelte"
import { fade, fly } from "svelte/transition"

const FOCUSABLE =
  "button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex='-1'])"

$effect(() => {
  void [nav.agent, nav.doc, nav.table, nav.harness]

  if (shell.narrow) {
    shell.drawer = false
  }
})

if (desktop) {
  onNewChatFloat(() => {
    floatNew(m.chat_new()).catch(e => logFailure("float new chat", e))
  })
}

const keydown = (e: KeyboardEvent) => {
  handleShortcut(e)

  if (shell.overlay && e.key === "Escape" && !e.defaultPrevented) {
    shell.closeDrawer()
  }
}

const closeOutside = (e: PointerEvent) => {
  const target = e.target instanceof Element ? e.target : null

  if (
    shell.overlay &&
    !target?.closest("[data-sidebar-drawer], [data-sidebar-trigger], :popover-open")
  ) {
    shell.closeDrawer()
  }
}

const focusDrawer = (node: HTMLElement) => {
  if (shell.peek) {
    return
  }

  const first = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].find(
    e => !e.closest("[inert]"),
  )

  ;(first ?? node).focus()

  return () => {
    tick().then(() =>
      document.querySelector<HTMLElement>("[data-sidebar-trigger]")?.focus(),
    )
  }
}

const docked = $derived(!floating.has(SIDEBAR))

const resize = (e: PointerEvent & { currentTarget: HTMLElement }) => {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  const left = e.currentTarget.parentElement?.getBoundingClientRect().left ?? 0

  trackPointer(e, p => shell.resize((p.clientX - left) / rem))
}
</script>

<svelte:window
  onkeydown={keydown}
  onpointerdown={closeOutside}
  oncontextmenu={handleContextMenu}
/>

<div class="window-frame flex h-dvh flex-col bg-base-200" data-frame>
<div class="flex min-h-0 flex-1 gap-2 p-2 max-sm:gap-0 max-sm:p-1" data-shell>
  {#if docked && (!shell.collapsed || shell.compact)}
    <div
      class="flex min-h-0 shrink-0 transition-width"
      style:width="{shell.collapsed ? RAIL_REM : shell.width}rem"
    >
      <Sidebar rail={shell.collapsed} />
    </div>
    {#if !shell.collapsed}
      <ResizeHandle
        label={m.shell_resize_pane()}
        data-resize
        onpointerdown={resize}
        ondblclick={shell.reset}
      />
    {/if}
  {:else if docked && !shell.drawer}
    <div
      class="fixed bottom-0 left-0 z-20 w-2"
      style:top="{225 / settings.scale}rem"
      aria-hidden="true"
      onpointerenter={shell.openDrawer}
    ></div>
  {/if}
  <Workspace>
    {#snippet files()}
      {#await import("@atrix/files/components/mobile/FilesPage.svelte") then { default: FilesPage }}
        <FilesPage />
      {/await}
    {/snippet}
  </Workspace>
</div>
</div>

{#if docked && shell.overlay && shell.narrow}
  <div
    class="fixed inset-0 z-30 bg-base-100/50 backdrop-blur-sm"
    aria-hidden="true"
    transition:fade={{ duration: 140 }}
  ></div>
{/if}
{#if docked && shell.overlay}
  <div
    role="dialog"
    tabindex="-1"
    aria-label={m.shell_sidebar()}
    class="fixed bottom-0 z-30 flex max-w-viewport px-2 pb-2 max-sm:max-w-5/6 max-sm:px-0 max-sm:pb-0"
    style:top={shell.narrow ? "0" : `${225 / settings.scale}rem`}
    style:left="{shell.compact ? RAIL_REM + 0.5 : 0}rem"
    style:width="{shell.width + 1}rem"
    data-sidebar-drawer
    transition:fly={{ x: -16, duration: 160 }}
    onpointerleave={shell.leaveDrawer}
    {@attach focusDrawer}
  >
    <Sidebar />
  </div>
{/if}

<Palette />
<SettingsDialog />
<ContextMenu />
<SelectionReply />
<CallDock />

{#if platform === "android"}
  {#await import("@atrix/files/components/mobile/ShareWatch.svelte") then { default: ShareWatch }}
    <ShareWatch />
  {/await}
{/if}

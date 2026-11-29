<script lang="ts">
  import { ensureDevice } from "@atrix/shell/device.js"
  import { adoptLegacyPins } from "@atrix/shell/dock/dock.svelte.ts"
  import {
    DockBar,
    DockLayout,
    dockAwake,
    previewHover,
    startDock,
    TrayStatus,
    watchPopovers,
  } from "@atrix/shell/dock/index.js"
  import EditBar from "@atrix/shell/edit/EditBar.svelte"
  import { Editor, editing, watchEdit } from "@atrix/shell/edit/index.js"
  import { startTimerWatch } from "@atrix/shell/launcher/index.js"
  import { reducedMotion } from "@atrix/shell/motion.ts"
  import * as native from "@atrix/shell/native/index.js"
  import { onDevice } from "@atrix/shell/settings/index.ts"
  import { listen } from "@tauri-apps/api/event"
  import { getCurrentWindow, Window } from "@tauri-apps/api/window"
  import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart"
  import { tick, untrack } from "svelte"
  import { innerHeight, innerWidth } from "svelte/reactivity/window"

  const HIDE_SLIDE = 140

  const layout = new DockLayout()

  const editor = new Editor()

  const status = new TrayStatus(() => layout.device.showNotifications && dockAwake.visible)

  let ready = $state(false)
  let hovered = $state(false)
  let edgeHover = $state(false)
  let held = $state(false)
  let pageHidden = $state(false)
  let peeking = $state(false)

  const device = $derived(layout.device)

  const hotkey = $derived(`${device.launcherTrigger}|${device.launcherShortcut}`)

  const editBox = $derived(
    editing.on
      ? { left: 0, top: 0, right: innerWidth.current ?? 0, bottom: innerHeight.current ?? 0 }
      : null,
  )

  $effect(() => {
    const box = editBox ?? layout.menuBox

    native
      .extendTaskbar(layout.lift, box ? [box.left, box.top, box.right, box.bottom] : null)
      .catch(() => undefined)
  })

  const refreshVisibility = async () => {
    const launcher = await Window.getByLabel("launcher")

    held = (await launcher?.isVisible().catch(() => false)) ?? false
  }

  $effect(() => {
    ensureDevice().then(d => {
      layout.device = d
      editor.accept(d)
      ready = true
      adoptLegacyPins(d).catch(() => undefined)
    })
    native
      .dockMaximized()
      .then(maximized => {
        layout.maximized = maximized
      })
      .catch(() => undefined)

    const stops = [
      onDevice(d => {
        layout.device = d
        editor.accept(d)
      }),
      listen<"undo" | "redo">("edit-history", e => {
        if (e.payload === "undo") {
          editor.undo()
        } else {
          editor.redo()
        }
      }),
      native.onWindowShown("launcher", refreshVisibility),
      listen<string>("window-hidden", refreshVisibility),
      listen("foreground-changed", () => {
        // the pointer still being over the dock means the user is interacting, not leaving
        if (!hovered) {
          layout.closeMenus()
        }
      }),
      listen("atrix-close-menus", () => {
        layout.closeLocal()
      }),
      listen<string>("window-shown", e => {
        if (!["taskbar", "topbar", "preview"].includes(e.payload)) {
          layout.closeMenus()
        }
      }),
      listen<boolean>("dock-peek", e => {
        peeking = e.payload
      }),
      native.onDockEdge(atEdge => {
        edgeHover = atEdge
      }),
      native.onDockMaximized(maximized => {
        layout.maximized = maximized
      }),
      listen<{ visible: boolean }>("dock-visible", e => {
        layout.dockHidden = !e.payload.visible

        if (layout.dockHidden) {
          hovered = false
          edgeHover = false
          layout.inside = false
          layout.closeMenus()
        } else {
          untrack(layout.applyLayout)
        }
      }),
      native.onDockFullscreen(fullscreen => {
        if (fullscreen) {
          layout.closeMenus()
        }
      }),
      getCurrentWindow().onFocusChanged(({ payload }) => layout.focusChanged(payload)),
    ]
    const stopPopovers = watchPopovers(layout.claim)
    const stopDock = startDock()
    const stopTimers = startTimerWatch()
    const stopEditWatch = watchEdit()

    refreshVisibility()

    return () => {
      stopPopovers()
      stopDock()
      stopTimers()
      stopEditWatch()

      for (const stop of stops) {
        stop.then(fn => fn())
      }
    }
  })

  let applyTimer: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    void layout.staticKey
    void layout.dockWidth

    if (!ready) {
      return
    }

    clearTimeout(applyTimer)
    applyTimer = setTimeout(() => untrack(layout.applyLayout), 60)

    return () => clearTimeout(applyTimer)
  })

  $effect(() => {
    if (!ready) {
      return
    }

    const [trigger, shortcut] = hotkey.split("|")
    const launcher = device.features.launcher

    native
      .setLauncherShortcut(launcher && trigger !== "win" ? shortcut : null)
      .catch(() => undefined)
    native.setWinKeyCapture(launcher && trigger !== "shortcut").catch(() => undefined)
  })

  $effect(() => {
    if (!ready) {
      return
    }

    native.setFeatures($state.snapshot(device.features)).catch(() => undefined)
  })

  // appbar.rs reserves the startup height from the stored dockIslands before this page runs
  $effect(() => {
    if (ready && device.dockIslands !== layout.islands) {
      layout.patch({ dockIslands: layout.islands })
    }
  })

  $effect(() => {
    if (!ready || !device.onboarded) {
      return
    }

    const wanted = device.autostart

    isEnabled()
      .then(on => (on === wanted ? undefined : wanted ? enable() : disable()))
      .catch(() => undefined)
  })

  const stay = $derived(
    editing.on ||
      !device.dockAutoHide ||
      layout.desktop ||
      hovered ||
      edgeHover ||
      held ||
      peeking ||
      previewHover.over ||
      layout.menuBox !== null,
  )

  let motionRun = 0

  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))

  const conceal = async () => {
    const run = ++motionRun

    layout.closeMenus()

    if (device.dockHideAnimation && !reducedMotion()) {
      layout.hiding = true
      await new Promise(resolve => setTimeout(resolve, HIDE_SLIDE))
    }

    if (run === motionRun) {
      layout.collapsed = true
    }
  }

  const reveal = async () => {
    const run = ++motionRun
    const regrow = layout.collapsed

    layout.collapsed = false

    if (!layout.hiding) {
      return
    }

    if (regrow) {
      await tick()
      await frame()
      await frame()
    }

    if (run === motionRun) {
      layout.hiding = false
    }
  }

  $effect(() => {
    if (!ready || layout.dockHidden) {
      return
    }

    if (stay) {
      untrack(reveal)

      return
    }

    const timer = setTimeout(conceal, device.dockHideDelay)

    return () => clearTimeout(timer)
  })

  $effect(() => {
    dockAwake.visible = !layout.dockHidden && !pageHidden
  })
</script>

<svelte:document
  onmouseenter={() => {
    hovered = true
    layout.inside = true
  }}
  onmouseleave={() => {
    hovered = false
    layout.inside = false
  }}
  onpointermove={() => {
    if (!hovered) {
      hovered = true
      layout.inside = true
    }
  }}
  ondragend={() => {
    // a drag swallows mouseleave, so the dock would stay lifted after a drop outside it
    hovered = false
    layout.inside = false
  }}
  onvisibilitychange={() => {
    pageHidden = document.visibilityState !== "visible"
  }}
/>

<svelte:window
  onkeydown={e => {
    if (!editing.on || !(e.ctrlKey || e.metaKey)) {
      return
    }

    const key = e.key.toLowerCase()

    if (key === "z" && !e.shiftKey) {
      e.preventDefault()
      editor.undo()
    } else if ((key === "z" && e.shiftKey) || key === "y") {
      e.preventDefault()
      editor.redo()
    }
  }}
/>

<DockBar
  {layout}
  {status}
  editor={editing.on ? editor : undefined}
/>

{#if editing.on}
  <EditBar {editor} {layout} />
{/if}

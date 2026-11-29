<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import { stopEdit } from "@atrix/shell/edit/index.js"
  import * as native from "@atrix/shell/native/index.js"
  import { emitTo, listen } from "@tauri-apps/api/event"

  const raise = () => {
    native.editRaise().catch(() => undefined)
  }

  const history = (step: "undo" | "redo") => {
    emitTo("taskbar", "edit-history", step).catch(() => undefined)
  }

  $effect(() => {
    raise()

    const stop = listen<string>("window-shown", e => {
      if (e.payload === "edit") {
        raise()
      }
    })

    return () => {
      stop.then(off => off())
    }
  })

  const keydown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault()
      stopEdit()

      return
    }

    if (!(e.ctrlKey || e.metaKey)) {
      return
    }

    const key = e.key.toLowerCase()

    if (key === "z" && !e.shiftKey) {
      e.preventDefault()
      history("undo")
    } else if ((key === "z" && e.shiftKey) || key === "y") {
      e.preventDefault()
      history("redo")
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<button
  type="button"
  class="absolute inset-0 cursor-default bg-base-100/50"
  aria-label={m.dock_edit_done()}
  onclick={stopEdit}
></button>

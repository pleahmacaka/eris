import { listen } from "@tauri-apps/api/event"
import * as native from "#lib/native/index.js"

const HOVER_DELAY = 400
const LEAVE_GRACE = 260

let openTimer: ReturnType<typeof setTimeout> | undefined
let closeTimer: ReturnType<typeof setTimeout> | undefined
let listening = false
let clicked = false
let shown = false

export const previewHover = $state({ over: false })

const stopTimers = () => {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
}

const watchPreview = () => {
  if (listening) {
    return
  }

  listening = true

  Promise.all([
    listen<boolean>("preview-hover", e => {
      previewHover.over = e.payload

      if (previewHover.over) {
        clearTimeout(closeTimer)

        return
      }

      closePreview()
    }),
    listen("preview-hidden", () => {
      previewHover.over = false
      clicked = false
      shown = false
    }),
  ]).catch(() => {
    listening = false
  })
}

export const openPreview = (windows: number[], center: number) => {
  watchPreview()
  stopTimers()

  if (windows.length === 0) {
    return
  }

  const show = () => {
    shown = true
    native.previewShow(windows, center).catch(() => undefined)
  }

  if (shown) {
    show()

    return
  }

  openTimer = setTimeout(show, HOVER_DELAY)
}

export const togglePreview = (windows: number[], center: number) => {
  watchPreview()

  if (clicked) {
    dismissPreview()

    return
  }

  stopTimers()
  clicked = true
  shown = true
  native.previewShow(windows, center).catch(() => undefined)
}

export const closePreview = () => {
  stopTimers()

  closeTimer = setTimeout(() => {
    if (previewHover.over) {
      return
    }

    shown = false
    native.previewHide().catch(() => undefined)
  }, LEAVE_GRACE)
}

export const dismissPreview = () => {
  stopTimers()
  clicked = false
  previewHover.over = false
  shown = false
  native.previewHide().catch(() => undefined)
}

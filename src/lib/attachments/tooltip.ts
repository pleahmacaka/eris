import type { Attachment } from "svelte/attachments"

const DELAY_MS = 450
const WARM_MS = 300
const GAP_PX = 6
const MARGIN_PX = 8

let bubble: HTMLElement | null = null
let owner: HTMLElement | null = null
let timer = 0
let hiddenAt = 0

const hide = (anchor?: HTMLElement) => {
  if (anchor && owner !== anchor) {
    return
  }

  clearTimeout(timer)

  if (owner) {
    hiddenAt = performance.now()
  }

  owner = null

  if (bubble?.matches(":popover-open")) {
    bubble.hidePopover()
  }
}

const bubbleElement = () => {
  if (bubble) {
    return bubble
  }

  bubble = document.createElement("div")
  bubble.popover = "manual"
  bubble.role = "tooltip"
  bubble.className = "hover-tip"
  document.body.append(bubble)

  addEventListener("scroll", () => hide(), { capture: true, passive: true })
  addEventListener("blur", () => hide())
  addEventListener("resize", () => hide())
  addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      hide()
    }
  })

  return bubble
}

const place = (anchor: HTMLElement, element: HTMLElement) => {
  const box = anchor.getBoundingClientRect()
  const above = box.top - GAP_PX - element.offsetHeight
  const top = above >= MARGIN_PX ? above : box.bottom + GAP_PX
  const centered = box.left + box.width / 2 - element.offsetWidth / 2
  const left = Math.min(
    Math.max(centered, MARGIN_PX),
    innerWidth - element.offsetWidth - MARGIN_PX,
  )

  element.style.translate = `${left}px ${top}px`
}

const show = (anchor: HTMLElement, text: string) => {
  if (!anchor.isConnected) {
    return
  }

  const element = bubbleElement()

  owner = anchor
  element.textContent = text

  if (!element.matches(":popover-open")) {
    element.showPopover()
  }

  place(anchor, element)
}

export const tooltip =
  (text: string | null | undefined): Attachment<HTMLElement> =>
  node => {
    if (!text) {
      return
    }

    const enter = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        return
      }

      clearTimeout(timer)

      const warm = owner !== null || performance.now() - hiddenAt < WARM_MS

      timer = window.setTimeout(() => show(node, text), warm ? 0 : DELAY_MS)
    }
    const leave = () => hide(node)
    const focus = () => {
      if (node.matches(":focus-visible")) {
        show(node, text)
      }
    }

    node.addEventListener("pointerenter", enter)
    node.addEventListener("pointerleave", leave)
    node.addEventListener("pointerdown", leave)
    node.addEventListener("focus", focus)
    node.addEventListener("blur", leave)

    if (owner === node) {
      show(node, text)
    }

    return () => {
      node.removeEventListener("pointerenter", enter)
      node.removeEventListener("pointerleave", leave)
      node.removeEventListener("pointerdown", leave)
      node.removeEventListener("focus", focus)
      node.removeEventListener("blur", leave)
      queueMicrotask(() => {
        if (!node.isConnected) {
          hide(node)
        }
      })
    }
  }

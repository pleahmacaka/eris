import type { Attachment } from "svelte/attachments"

const NEAR_REM = 4

const near = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) *
  NEAR_REM

export const stickBottom = (scroller: HTMLElement) => {
  let stuck = true

  const scrolled = () => {
    stuck = Math.abs(scroller.scrollTop) < near()
  }

  const grown = new ResizeObserver(() => {
    if (stuck) {
      scroller.scrollTop = 0
    }
  })

  for (const child of scroller.children) {
    grown.observe(child)
  }

  scroller.addEventListener("scroll", scrolled, { passive: true })

  return () => {
    grown.disconnect()
    scroller.removeEventListener("scroll", scrolled)
  }
}

// the reverse-column scroller anchors its bottom, so the rendered top is |scrollTop| from the bottom
export const revealEarlier =
  (reach: () => void): Attachment<HTMLElement> =>
  scroller => {
    const scrolled = () => {
      const max = scroller.scrollHeight - scroller.clientHeight

      if (max > 0 && Math.abs(scroller.scrollTop) >= max - near()) {
        reach()
      }
    }

    scroller.addEventListener("scroll", scrolled, { passive: true })

    return () => {
      scroller.removeEventListener("scroll", scrolled)
    }
  }

export const pinToggles = (scroller: HTMLElement) => {
  let held: { summary: Element; top: number } | null = null

  const press = (e: Event) => {
    const summary =
      e.target instanceof Element ? e.target.closest("summary") : null

    held = summary
      ? { summary, top: summary.getBoundingClientRect().top }
      : null
  }

  const toggled = () => {
    if (held) {
      scroller.scrollTop += held.summary.getBoundingClientRect().top - held.top
      held = null
    }
  }

  scroller.addEventListener("click", press, true)
  scroller.addEventListener("toggle", toggled, true)

  return () => {
    scroller.removeEventListener("click", press, true)
    scroller.removeEventListener("toggle", toggled, true)
  }
}

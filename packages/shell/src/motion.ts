const FADE_MS = 120

const RISE_MS = 180

const STAGGER_MS = 30

const STAGGER_LIMIT = 5

const SETTLE_EASE = "cubic-bezier(0.2, 0, 0, 1)"

export const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches

export const fadeShell = (el: HTMLElement, out: boolean) => {
  if (reducedMotion()) {
    return
  }

  for (const animation of el.getAnimations()) {
    animation.cancel()
  }

  el.animate([{ opacity: out ? 1 : 0 }, { opacity: out ? 0 : 1 }], {
    duration: FADE_MS,
    easing: out ? "ease-in" : "ease-out",
    fill: out ? "forwards" : "backwards",
  })
}

export const staggerIn = (elements: Element[]) => {
  if (reducedMotion()) {
    return
  }

  elements.forEach((el, index) => {
    el.animate(
      [
        { opacity: 0, transform: "translateY(0.75rem)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: RISE_MS,
        delay: Math.min(index, STAGGER_LIMIT) * STAGGER_MS,
        easing: SETTLE_EASE,
        fill: "backwards",
      },
    )
  })
}

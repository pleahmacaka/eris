import type { Cursor, Frame, Run } from "./pty"

const BOLD = 1
const ITALIC = 1 << 1
const FAINT = 1 << 2
const STRIKE = 1 << 3
const OVERLINE = 1 << 4
const UNDERLINE_SHIFT = 5
const BOLD_WEIGHT = 700

export type Font = { family: string; size: number; weight: number }

export type Metrics = {
  width: number
  height: number
  ascent: number
  baseline: number
}

export type Colors = { cursor: string; accent: string }

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`

const printable = (text: string) => [...text].every(c => c >= " " && c <= "~")

const fontString = (font: Font, flags: number) => {
  const weight = flags & BOLD ? Math.max(BOLD_WEIGHT, font.weight) : font.weight
  const style = flags & ITALIC ? "italic " : ""

  return `${style}${weight} ${font.size}px ${font.family}`
}

export const measure = (font: Font): Metrics => {
  const dpr = window.devicePixelRatio || 1
  const context = document.createElement("canvas").getContext("2d")

  if (!context) {
    return {
      width: font.size * 0.6,
      height: font.size,
      ascent: font.size,
      baseline: font.size,
    }
  }

  context.font = fontString(font, 0)

  const probe = context.measureText("M")
  const ascent = probe.fontBoundingBoxAscent
  const descent = probe.fontBoundingBoxDescent
  const height = Math.ceil((ascent + descent) * dpr) / dpr

  return {
    width: probe.width,
    height,
    ascent,
    baseline: (height - ascent - descent) / 2 + ascent,
  }
}

export class Painter {
  #canvas: HTMLCanvasElement

  #context: CanvasRenderingContext2D | null

  #font: Font

  #metrics: Metrics

  #colors: Colors

  #rows: Run[][] = []

  #background = 0

  #cursor: Cursor | null = null

  #focused = false

  #blinkOn = true

  #width = 0

  #height = 0

  #dpr = 1

  constructor(canvas: HTMLCanvasElement, font: Font, colors: Colors) {
    this.#canvas = canvas
    this.#context = canvas.getContext("2d", { alpha: false })
    this.#font = font
    this.#metrics = measure(font)
    this.#colors = colors
  }

  get metrics() {
    return this.#metrics
  }

  get font() {
    return this.#font
  }

  setFont(font: Font) {
    this.#font = font
    this.#metrics = measure(font)
    this.paintAll()
  }

  setColors(colors: Colors) {
    this.#colors = colors
    this.paintCursor()
  }

  setFocused(focused: boolean) {
    this.#focused = focused
    this.#blinkOn = true
    this.paintCursor()
  }

  get blinking() {
    return this.#focused && (this.#cursor?.blink ?? false)
  }

  blink() {
    this.#blinkOn = !this.#blinkOn
    this.paintCursor()
  }

  size(width: number, height: number) {
    const dpr = window.devicePixelRatio || 1

    if (width === this.#width && height === this.#height && dpr === this.#dpr) {
      return
    }

    this.#width = width
    this.#height = height
    this.#dpr = dpr
    this.#canvas.width = Math.round(width * dpr)
    this.#canvas.height = Math.round(height * dpr)
    this.#metrics = measure(this.#font)
    this.paintAll()
  }

  apply(frame: Frame) {
    const previous = this.#cursor

    this.#background = frame.bg

    if (frame.full) {
      this.#rows = Array.from({ length: frame.rows }, () => [])
    }

    this.#rows.length = frame.rows

    const touched = new Set<number>()

    for (const line of frame.lines) {
      this.#rows[line.y] = line.runs
      touched.add(line.y)
    }

    this.#cursor = frame.cursor
    this.#blinkOn = true

    if (frame.full) {
      this.paintAll()

      return
    }

    if (previous) {
      touched.add(previous.y)
    }

    if (frame.cursor) {
      touched.add(frame.cursor.y)
    }

    for (const y of touched) {
      this.#paintRow(y)
    }
  }

  paintAll() {
    const context = this.#context

    if (!context) {
      return
    }

    context.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0)
    context.fillStyle = hex(this.#background)
    context.fillRect(0, 0, this.#width, this.#height)

    for (let y = 0; y < this.#rows.length; y++) {
      this.#paintRow(y)
    }
  }

  paintCursor() {
    if (this.#cursor) {
      this.#paintRow(this.#cursor.y)
    }
  }

  #snap(value: number) {
    return Math.round(value * this.#dpr) / this.#dpr
  }

  #paintRow(y: number) {
    const context = this.#context
    const runs = this.#rows[y]

    if (!context || !runs) {
      return
    }

    const { width, height, baseline } = this.#metrics
    const top = y * height

    context.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0)
    context.save()
    context.beginPath()
    context.rect(0, top, this.#width, height)
    context.clip()
    context.fillStyle = hex(this.#background)
    context.fillRect(0, top, this.#width, height)

    for (const run of runs) {
      if (run.bg !== null) {
        const left = this.#snap(run.x * width)
        const right = this.#snap((run.x + run.n * run.w) * width)

        context.fillStyle = hex(run.bg)
        context.fillRect(left, top, right - left, height)
      }
    }

    context.textBaseline = "alphabetic"

    for (const run of runs) {
      this.#paintText(context, run, top + baseline, run.fg)
      this.#paintLines(context, run, top)
    }

    this.#paintCursorAt(context, y)
    context.restore()
  }

  #paintText(
    context: CanvasRenderingContext2D,
    run: Run,
    baseline: number,
    color: number,
  ) {
    if (run.t.trim() === "") {
      return
    }

    const { width } = this.#metrics

    context.font = fontString(this.#font, run.f)
    context.fillStyle = hex(color)
    context.globalAlpha = run.f & FAINT ? 0.5 : 1

    if (run.w === 1 && printable(run.t)) {
      context.fillText(run.t, run.x * width, baseline)
    } else {
      const chars = [...run.t]
      const cells = chars.length === run.n ? chars : [run.t]

      cells.forEach((cell, index) => {
        context.fillText(cell, (run.x + index * run.w) * width, baseline)
      })
    }

    context.globalAlpha = 1
  }

  #paintLines(context: CanvasRenderingContext2D, run: Run, top: number) {
    const underline = run.f >> UNDERLINE_SHIFT

    if (!underline && !(run.f & (STRIKE | OVERLINE))) {
      return
    }

    const { width, height, baseline, ascent } = this.#metrics
    const thickness = Math.max(1 / this.#dpr, this.#snap(this.#font.size / 14))
    const left = run.x * width
    const span = run.n * run.w * width

    context.fillStyle = hex(run.fg)

    if (underline) {
      const at = this.#snap(
        top + Math.min(baseline + thickness * 2, height - thickness),
      )

      context.fillRect(left, at, span, thickness)

      if (underline === 2) {
        context.fillRect(left, at - thickness * 2, span, thickness)
      }
    }

    if (run.f & STRIKE) {
      context.fillRect(
        left,
        this.#snap(top + baseline - ascent * 0.3),
        span,
        thickness,
      )
    }

    if (run.f & OVERLINE) {
      context.fillRect(left, top, span, thickness)
    }
  }

  #paintCursorAt(context: CanvasRenderingContext2D, y: number) {
    const cursor = this.#cursor

    if (!cursor || cursor.y !== y || (this.blinking && !this.#blinkOn)) {
      return
    }

    const { width, height, baseline } = this.#metrics
    const left = this.#snap(cursor.x * width)
    const span = this.#snap((cursor.wide ? 2 : 1) * width)
    const top = y * height
    const thin = (Math.max(1, Math.round(this.#dpr)) / this.#dpr) * 2
    const shape = this.#focused ? cursor.shape : "hollow"

    context.fillStyle = this.#colors.cursor
    context.strokeStyle = this.#colors.cursor

    if (shape === "block") {
      context.fillRect(left, top, span, height)
      context.font = fontString(this.#font, 0)
      context.fillStyle = this.#colors.accent
      context.fillText(cursor.text, left, top + baseline)
    } else if (shape === "bar") {
      context.fillRect(left, top, thin, height)
    } else if (shape === "underline") {
      context.fillRect(left, top + height - thin, span, thin)
    } else {
      const inset = 0.5 / this.#dpr

      context.lineWidth = 1 / this.#dpr
      context.strokeRect(
        left + inset,
        top + inset,
        span - inset * 2,
        height - inset * 2,
      )
    }
  }
}

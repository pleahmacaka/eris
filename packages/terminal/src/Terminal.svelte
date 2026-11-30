<script lang="ts">
import { settings } from "@atrix/core/store/settings.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager"
import { untrack } from "svelte"
import { on } from "svelte/events"
import { conpty, escapeKey } from "./escape"
import {
  attach,
  copy,
  type Frame,
  focus,
  type Input,
  input,
  type Mods,
  pointer,
  resize,
  scroll,
  show,
  spawn,
  theme,
  write,
} from "./pty"
import { loadFont } from "./ready"
import { type Font, Painter } from "./screen"
import { enginePalette, THEME_ATTRIBUTES, terminalTheme } from "./theme"

let {
  shell,
  cwd = null,
  pty = null,
  run,
  active = true,
  shown = true,
  onexit,
  onpty,
  ontitle,
  oninput,
  class: className,
}: {
  shell: string
  cwd?: string | null
  pty?: number | null
  run?: string
  active?: boolean
  shown?: boolean
  onexit?: (code: number) => void
  onpty?: (id: number) => void
  ontitle?: (title: string) => void
  oninput?: (data: string) => void
  class?: string
} = $props()

const BLINK = 600

let host = $state<HTMLDivElement>()

let canvas = $state<HTMLCanvasElement>()

let keyboard = $state<HTMLTextAreaElement>()

let painter = $state.raw<Painter>()

let session = $state<number | null>(null)

let background = $state<string>()

let composing = $state("")

let caret = $state({ left: 0, top: 0, height: 1 })

let mouse = $state(false)

let screen = { selected: false, alternate: false, title: "" }

let fontRequest = 0

const rem = (value: number) =>
  `${value / Number.parseFloat(getComputedStyle(document.documentElement).fontSize)}rem`

const modifiers = (e: KeyboardEvent | MouseEvent): Mods => ({
  shift: e.shiftKey,
  ctrl: e.ctrlKey,
  alt: e.altKey,
  meta: e.metaKey,
})

const send = (id: number, data: Input) =>
  input(id, data).then(bytes => {
    if (bytes) {
      oninput?.(bytes)
    }
  })

const copySelection = () => {
  if (session !== null) {
    copy(session).then(text => {
      if (text) {
        writeText(text)
      }
    })
  }
}

// an image clipboard has no text; Claude Code reads it on Alt+V under Windows and on Ctrl+V elsewhere, WSL included
const imagePasteKey = () =>
  navigator.userAgent.includes("Windows") && !shell.startsWith("wsl:")
    ? "\x1bv"
    : "\x16"

const paste = async () => {
  const id = session
  const text = await readText().catch(() => "")

  if (id === null) {
    return
  }

  if (text) {
    send(id, {
      kind: "paste",
      text: text.replaceAll("\r\n", "\r").replaceAll("\n", "\r"),
    })
  } else {
    send(id, { kind: "text", text: imagePasteKey() })
  }
}

const latin = (e: KeyboardEvent) => {
  if (e.code.startsWith("Key")) {
    const letter = e.code.slice(3).toLowerCase()

    return e.shiftKey ? letter.toUpperCase() : letter
  }

  return [...e.key].length === 1 ? e.key : null
}

const shortcut = (e: KeyboardEvent) => {
  const ctrl = e.ctrlKey && !e.altKey && !e.metaKey
  const bare = !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey

  if (e.key === "Escape" && bare && conpty(shell) && session !== null) {
    send(session, { kind: "text", text: escapeKey(shell) })

    return true
  }

  if (ctrl && e.code === "KeyV") {
    paste()

    return true
  }

  if (ctrl && e.code === "KeyC" && (e.shiftKey || screen.selected)) {
    copySelection()

    return true
  }

  return false
}

const keyText = (e: KeyboardEvent) => {
  if (e.getModifierState("AltGraph")) {
    return [...e.key].length === 1 ? e.key : null
  }

  if (e.ctrlKey || e.altKey) {
    return latin(e)
  }

  return [...e.key].length === 1 ? e.key : null
}

const onkeydown = (e: KeyboardEvent) => {
  e.stopPropagation()

  if (e.isComposing || e.key === "Process" || e.key === "Dead") {
    return
  }

  e.preventDefault()

  if (session === null || shortcut(e)) {
    return
  }

  const altGraph = e.getModifierState("AltGraph")
  const mods = altGraph
    ? { shift: false, ctrl: false, alt: false, meta: false }
    : modifiers(e)

  send(session, {
    kind: "key",
    code: e.code,
    text: keyText(e),
    action: e.repeat ? "repeat" : "press",
    ...mods,
  })
}

const onkeyup = (e: KeyboardEvent) => {
  e.stopPropagation()

  if (session === null || e.isComposing || e.key === "Process") {
    return
  }

  send(session, {
    kind: "key",
    code: e.code,
    text: null,
    action: "release",
    ...modifiers(e),
  })
}

// keys an IME passes through outside a composition, like the space that commits Hangul, only arrive here
const onbeforeinput = (e: InputEvent) => {
  if (e.inputType === "insertText" && !e.isComposing && e.data && session !== null) {
    e.preventDefault()
    send(session, { kind: "text", text: e.data })
  }
}

const oncompositionend = (e: CompositionEvent) => {
  composing = ""

  if (e.data && session !== null) {
    send(session, { kind: "text", text: e.data })
  }

  if (keyboard) {
    keyboard.value = ""
  }
}

const oncontextmenu = (e: MouseEvent) => {
  e.preventDefault()
  e.stopPropagation()

  if (screen.selected) {
    copySelection()
  } else {
    paste()
  }
}

const local = (e: PointerEvent | WheelEvent) => {
  const rect = canvas?.getBoundingClientRect()

  return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) }
}

const onpointerdown = (e: PointerEvent) => {
  keyboard?.focus({ preventScroll: true })

  if (session === null || (e.button === 2 && !mouse)) {
    return
  }

  e.preventDefault()
  canvas?.setPointerCapture(e.pointerId)
  pointer(session, { kind: "down", button: e.button, ...local(e), ...modifiers(e) })
}

const onpointermove = (e: PointerEvent) => {
  if (session === null || (e.buttons === 0 && !mouse)) {
    return
  }

  pointer(session, { kind: "move", button: null, ...local(e), ...modifiers(e) })
}

const onpointerup = (e: PointerEvent) => {
  if (session === null || (e.button === 2 && !mouse)) {
    return
  }

  pointer(session, { kind: "up", button: e.button, ...local(e), ...modifiers(e) })
}

let wheel = 0

const onwheel = (e: WheelEvent) => {
  const height = painter?.metrics.height ?? 1

  if (session === null) {
    return
  }

  e.preventDefault()

  const speed =
    mouse || screen.alternate ? 1 : settings.terminalScroll / 100
  const delta =
    e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY : e.deltaY / height

  wheel += delta * speed

  const lines = Math.trunc(wheel)

  wheel -= lines

  if (lines !== 0) {
    scroll(session, lines)
  }
}

const listen = (node: HTMLDivElement) => {
  const stops = [
    on(node, "contextmenu", oncontextmenu, { capture: true }),
    on(node, "wheel", onwheel, { passive: false }),
  ]

  return () => {
    for (const stop of stops) {
      stop()
    }
  }
}

const place = (frame: Frame) => {
  const metrics = painter?.metrics

  if (!metrics || !frame.cursor) {
    return
  }

  caret = {
    left: frame.cursor.x * metrics.width,
    top: frame.cursor.y * metrics.height,
    height: metrics.height,
  }
}

const receive = (frame: Frame) => {
  painter?.apply(frame)
  background = `#${frame.bg.toString(16).padStart(6, "0")}`
  mouse = frame.mouse
  screen = {
    selected: frame.selected,
    alternate: frame.alternate,
    title: screen.title,
  }

  if (frame.title !== screen.title) {
    screen.title = frame.title
    ontitle?.(frame.title)
  }

  if (frame.clipboard) {
    writeText(frame.clipboard)
  }

  place(frame)
}

const grid = () => {
  const metrics = painter?.metrics

  if (!host || !metrics || host.clientWidth === 0 || host.clientHeight === 0) {
    return { cols: 80, rows: 24 }
  }

  return {
    cols: Math.max(1, Math.floor(host.clientWidth / metrics.width)),
    rows: Math.max(1, Math.floor(host.clientHeight / metrics.height)),
  }
}

const fit = () => {
  if (!host || !painter || host.clientWidth === 0 || host.clientHeight === 0) {
    return
  }

  painter.size(host.clientWidth, host.clientHeight)

  const { cols, rows } = grid()

  if (session !== null) {
    resize(session, cols, rows, painter.metrics.width, painter.metrics.height)
  }
}

const palette = () => {
  const colors = terminalTheme()

  painter?.setColors({ cursor: colors.cursor, accent: colors.cursorAccent })

  if (session !== null) {
    theme(session, enginePalette(colors))
  }

  return colors
}

$effect(() => {
  const node = canvas

  if (!node) {
    return
  }

  let disposed = false
  let detach: (() => Promise<unknown>) | undefined
  const start = untrack(() => ({
    shell,
    cwd,
    pty,
    run,
    shown,
    font: settings.terminalFont,
    weight: settings.terminalWeight,
    size: settings.terminalSize,
  }))

  const open = async () => {
    const family = await loadFont(start.font, start.weight)

    if (disposed) {
      return
    }

    const colors = terminalTheme()
    const font: Font = { family, size: start.size, weight: start.weight }

    painter = new Painter(node, font, {
      cursor: colors.cursor,
      accent: colors.cursorAccent,
    })
    painter.setFocused(document.activeElement === keyboard)
    background = colors.background

    if (host) {
      painter.size(host.clientWidth, host.clientHeight)
    }

    const { cols, rows } = grid()
    const id =
      start.pty ??
      (await spawn({ shell: start.shell, cwd: start.cwd, cols, rows }).catch(
        () => null,
      ))

    if (id === null) {
      onexit?.(1)

      return
    }

    onpty?.(id)

    if (disposed) {
      return
    }

    session = id
    theme(id, enginePalette(colors))
    fit()

    const attached = await attach(id, {
      shown: start.shown,
      onFrame: frame => !disposed && receive(frame),
      onExit: code => !disposed && onexit?.(code),
    }).catch(() => null)

    if (!attached) {
      onexit?.(1)

      return
    }

    detach = attached.detach

    if (disposed) {
      detach()

      return
    }

    if (start.pty === null && start.run) {
      write(id, `${start.run}\r`)
    }
  }

  open()

  const resized = new ResizeObserver(fit)
  const recolor = new MutationObserver(() => {
    const colors = palette()

    background = colors.background
  })

  if (host) {
    resized.observe(host)
  }

  recolor.observe(document.documentElement, {
    attributes: true,
    attributeFilter: THEME_ATTRIBUTES,
  })

  return () => {
    disposed = true
    resized.disconnect()
    recolor.disconnect()
    detach?.()
    session = null
  }
})

$effect(() => {
  const current = painter
  const font = settings.terminalFont
  const weight = settings.terminalWeight
  const size = settings.terminalSize

  if (!current) {
    return
  }

  const request = ++fontRequest

  loadFont(font, weight).then(family => {
    if (request !== fontRequest) {
      return
    }

    current.setFont({ family, size, weight })
    fit()
  })
})

$effect(() => {
  const id = session

  if (id !== null) {
    show(id, shown)
  }
})

$effect(() => {
  const current = painter

  if (!current || !active) {
    return
  }

  const timer = setInterval(() => {
    if (current.blinking) {
      current.blink()
    }
  }, BLINK)

  return () => clearInterval(timer)
})

$effect(() => {
  if (active && painter) {
    fit()
    keyboard?.focus({ preventScroll: true })
  }
})

const onfocus = () => {
  painter?.setFocused(true)

  if (session !== null) {
    focus(session, true)
  }
}

const onblur = () => {
  painter?.setFocused(false)

  if (session !== null) {
    focus(session, false)
  }
}
</script>

<div
  class={["size-full overflow-hidden py-1.5 ps-3 pe-1", className]}
  style:background-color={background}
  {@attach listen}
>
  <div
    bind:this={host}
    class={["relative size-full", mouse ? "cursor-default" : "cursor-text"]}
  >
    <canvas
      bind:this={canvas}
      class="absolute inset-0 size-full"
      onpointerdown={onpointerdown}
      onpointermove={onpointermove}
      onpointerup={onpointerup}
    ></canvas>
    <textarea
      bind:this={keyboard}
      class="absolute w-1 resize-none overflow-hidden border-0 bg-transparent p-0 text-transparent caret-transparent opacity-0 outline-none"
      style:left={rem(caret.left)}
      style:top={rem(caret.top)}
      style:height={rem(caret.height)}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      aria-label={m.terminal_input()}
      onkeydown={onkeydown}
      onkeyup={onkeyup}
      onbeforeinput={onbeforeinput}
      oncompositionstart={() => (composing = "")}
      oncompositionupdate={e => (composing = e.data)}
      oncompositionend={oncompositionend}
      onfocus={onfocus}
      onblur={onblur}
    ></textarea>
    {#if composing}
      <span
        class="pointer-events-none absolute whitespace-pre bg-base-100 text-base-content underline"
        style:left={rem(caret.left)}
        style:top={rem(caret.top)}
        style:height={rem(caret.height)}
        style:line-height={rem(caret.height)}
        style:font-family={painter?.font.family}
        style:font-size={painter ? rem(painter.font.size) : undefined}
      >{composing}</span>
    {/if}
  </div>
</div>

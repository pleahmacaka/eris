import { Channel, invoke } from "@tauri-apps/api/core"

export type Shell = { id: string; name: string }

export type SerialPort = { id: string; name: string; detail: string | null }

export type SpawnOptions = {
  shell: string
  cwd: string | null
  cols: number
  rows: number
}

export type Run = {
  x: number
  w: number
  n: number
  t: string
  fg: number
  bg: number | null
  f: number
}

export type Line = { y: number; runs: Run[] }

export type CursorShape = "block" | "bar" | "underline" | "hollow"

export type Cursor = {
  x: number
  y: number
  shape: CursorShape
  blink: boolean
  wide: boolean
  text: string
}

export type Frame = {
  cols: number
  rows: number
  full: boolean
  lines: Line[]
  cursor: Cursor | null
  fg: number
  bg: number
  title: string
  selected: boolean
  mouse: boolean
  alternate: boolean
  clipboard: string | null
}

export type Mods = {
  shift: boolean
  ctrl: boolean
  alt: boolean
  meta: boolean
}

export type Input =
  | (Mods & {
      kind: "key"
      code: string
      text: string | null
      action: "press" | "repeat" | "release"
    })
  | { kind: "text"; text: string }
  | { kind: "paste"; text: string }

export type Pointer = Mods & {
  kind: "down" | "move" | "up"
  x: number
  y: number
  button: number | null
}

export type Theme = {
  foreground: number
  background: number
  cursor: number
  selectionForeground: number
  selectionBackground: number
  ansi: number[]
}

export type AttachOptions = {
  shown: boolean
  onFrame: (frame: Frame) => void
  onExit: (code: number) => void
}

const command = (name: string) => `plugin:atrix-terminal|${name}`

export const shells = () => invoke<Shell[]>(command("shells"))

export const serialPorts = () => invoke<SerialPort[]>(command("serial_ports"))

export const spawn = (spawn: SpawnOptions) =>
  invoke<number>(command("spawn"), { spawn })

export const write = (id: number, data: string) =>
  invoke(command("write"), { id, data })

export const input = (id: number, input: Input) =>
  invoke<string>(command("input"), { id, input })

export const resize = (
  id: number,
  cols: number,
  rows: number,
  cellWidth: number,
  cellHeight: number,
) => invoke(command("resize"), { id, cols, rows, cellWidth, cellHeight })

export const pointer = (id: number, pointer: Pointer) =>
  invoke(command("pointer"), { id, pointer })

export const scroll = (id: number, lines: number) =>
  invoke(command("scroll"), { id, lines })

export const focus = (id: number, focused: boolean) =>
  invoke(command("focus"), { id, focused })

export const show = (id: number, shown: boolean) =>
  invoke(command("show"), { id, shown })

export const theme = (id: number, theme: Theme) =>
  invoke(command("theme"), { id, theme })

export const copy = (id: number) => invoke<string>(command("copy"), { id })

export const kill = (id: number) => invoke(command("kill"), { id })

export const attach = async (
  id: number,
  { shown, onFrame, onExit }: AttachOptions,
) => {
  const frames = new Channel<Frame>()
  const exit = new Channel<number>()

  frames.onmessage = onFrame
  exit.onmessage = onExit

  await invoke(command("attach"), { id, frames, exit, shown })

  return {
    detach: () => invoke(command("detach"), { id, channel: frames.id }),
  }
}

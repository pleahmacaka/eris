import type { SessionUpdate } from "@agentclientprotocol/sdk"
import { z } from "zod"
import type { Asked, ChatItem, Shell } from "#lib/acp/items.ts"
import type { Reachable } from "#lib/acp/tools.ts"
import { gitAction } from "#lib/git/action.ts"
import { canvas } from "#lib/knowledge/canvas.ts"
import { editable, editablePatch } from "#lib/knowledge/document.ts"
import type {
  CanvasEntry,
  Change,
  Entry,
  Patch as KgPatch,
  Loaded,
  LoadedCanvas,
  Saved,
  SavedCanvas,
  StoredObject,
  Trashed,
  Version,
  WrittenObject,
} from "#lib/knowledge/store.ts"
import { gateway } from "#lib/store/local.svelte.ts"

export type {
  CanvasEntry,
  Change,
  Entry,
  KgPatch,
  Loaded,
  LoadedCanvas,
  Saved,
  SavedCanvas,
  StoredObject,
  Trashed,
  Version,
  WrittenObject,
}

export type HarnessKind = "claude" | "codex"

export const providerChoice = z.discriminatedUnion("source", [
  z.object({ source: z.literal("native") }),
  z.object({
    source: z.literal("gateway"),
    gateway: z.string(),
    model: z.string(),
  }),
])

export type ProviderChoice = z.infer<typeof providerChoice>

export const DEFAULT_PROVIDER = "*"

export type ProviderSource = "own" | "default" | "native"

export type HarnessInfo = {
  id: string
  name: string
  base: string
  kind: HarnessKind | null
  vendor: string | null
  profile: string | null
  enabled: boolean
  local: boolean
  login: string | null
  provider: ProviderChoice | null
  providerSource: ProviderSource
  providerModel: string | null
}

export type Wire =
  | "open-ai-chat"
  | "open-ai-responses"
  | "anthropic-messages"
  | "google-gen-ai"

export type Presence = "installed" | "runner" | "download" | "missing"

export type Available = {
  id: string
  name: string
  version: string
  description: string
  website: string | null
  repository: string | null
  state: Presence
  local: boolean
  requires: "node" | "uv" | null
  wires: Wire[]
  skills: boolean
  login: string | null
  vendor: string | null
  transcript: HarnessKind | null
}

const scope = z.enum(["user", "project"])

const globalSkill = z.object({
  name: z.string(),
  dir: z.string(),
  owner: z.string(),
  scope,
})

const globalTool = z.object({
  name: z.string(),
  kind: z.enum(["stdio", "http", "sse"]),
  target: z.string(),
  owner: z.string(),
  scope,
  path: z.string(),
})

export type GlobalSkill = z.infer<typeof globalSkill>

export type GlobalTool = z.infer<typeof globalTool>

export type GlobalItems = { skills: GlobalSkill[]; tools: GlobalTool[] }

const pairs = z.record(z.string(), z.string())

export const mcpServer = z.object({
  name: z.string().trim().min(1),
  transport: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("stdio"),
      command: z.string().trim().min(1),
      args: z.array(z.string()),
      env: pairs,
    }),
    z.object({
      type: z.enum(["http", "sse"]),
      url: z.string().trim().min(1),
      headers: pairs,
    }),
  ]),
})

export type McpServer = z.infer<typeof mcpServer>

const skillRef = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("atrix"),
    name: z.string(),
    content: z.string(),
  }),
  globalSkill.extend({ source: z.literal("global") }),
])

const toolRef = z.discriminatedUnion("source", [
  z.object({ source: z.literal("atrix"), server: mcpServer }),
  globalTool.extend({ source: z.literal("global") }),
])

export type SkillRef = z.infer<typeof skillRef>

export type ToolRef = z.infer<typeof toolRef>

export const composition = z.object({
  harness: z.string(),
  provider: providerChoice.nullable(),
  model: z.string().nullable(),
  skills: z.array(skillRef),
  tools: z.array(toolRef),
  instructions: z.string().nullable(),
  cwd: z.string().nullable(),
})

export type Composition = z.infer<typeof composition>

export type Skipped = { item: string; name: string | null; reason: string }

export type OpenSession = {
  id: string
  harness: string
  cwd: string
  title: string
  running: boolean
}

export type SessionSummary = OpenSession & {
  waiting: boolean
  since?: number
  subagents: { id: string; description: string }[]
}

export type Turn = { turn: number; seen: number; at?: number }

export type HostState = {
  boot?: string
  home: string
  harnesses: HarnessInfo[]
  available: Available[]
  open: SessionSummary[]
  external: { id: string; busy: boolean; waiting: boolean }[]
  knowledge: { ready: boolean; error: string | null }
  turns?: Record<string, Turn>
  defaultProvider?: ProviderChoice | null
}

export type Listed = {
  sessionId: string
  cwd: string
  title: string
  updatedAt: string | null
}

export type Ask = {
  title: string
  options: { optionId: string; name: string; kind: string }[]
}

export type ConfigChoice = {
  id: string
  name: string
  category: string | null
  current: string
  values: { value: string; name: string }[]
}

export type Limit = {
  id: string
  percent: number
  resetsAt: number | null
}

export type ContextUse = { used: number; size: number }

export type SessionView = OpenSession & {
  skipped?: Skipped[]
  items: ChatItem[]
  ask: Ask | null
  asked?: Asked | null
  config: ConfigChoice[]
  external?: boolean
  queued?: string[]
  queuedImages?: Record<string, string>
  pendingImages?: Record<string, string[]>
  context?: ContextUse
  contextFrom?: number
  contextChars?: Record<string, number>
  contextBase?: number
  limits?: Limit[]
  shells?: Shell[]
  model?: string
  since?: number
  tokens?: number
  pace?: Pace
  agents?: Subagent[]
  dialog?: TerminalDialog | null
  commands?: Command[]
  pinned?: string
}

export type Command = { name: string; description: string; hint?: string }

export type Pace = { tokens: number; ms: number }

export type TerminalDialog = {
  lines: string[]
  options: { digit: number; label: string; detail: string; current: boolean }[]
}

export const stroke = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("digit"), digit: z.number().int().min(0).max(9) }),
  z.object({ kind: z.literal("text"), text: z.string().max(4000) }),
  z.object({ kind: z.literal("tab") }),
  z.object({ kind: z.literal("enter") }),
  z.object({ kind: z.literal("escape") }),
  z.object({ kind: z.literal("up") }),
  z.object({ kind: z.literal("down") }),
  z.object({ kind: z.literal("left") }),
  z.object({ kind: z.literal("right") }),
])

export type Stroke = z.infer<typeof stroke>

export type Subagent = {
  id: string
  description: string
  step: string
  started?: number
  pace?: Pace
}

export type Patch = Partial<
  Pick<
    SessionView,
    "running" | "ask" | "config" | "title" | "since" | "commands" | "context"
  >
>

const ATTACHMENT_BASE64_MAX = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 4

const attachment = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("image"),
    name: z.string(),
    mimeType: z.string(),
    data: z.string(),
  }),
  z.object({
    kind: z.literal("text"),
    name: z.string(),
    mimeType: z.string(),
    text: z.string(),
  }),
  z.object({
    kind: z.literal("file"),
    name: z.string(),
    mimeType: z.string(),
    data: z.string().max(ATTACHMENT_BASE64_MAX),
  }),
])

export type Attachment = z.infer<typeof attachment>

export type StoredAttachment = Exclude<Attachment, { kind: "file" }>

export type Browse = {
  path: string
  parent: string | null
  dirs: { name: string; path: string }[]
}

export type Rows = { columns: string[]; rows: unknown[][] }

export type Executed = { changes: number; lastInsertRowid: number }

export const openArgs = z.object({
  harness: z
    .string()
    .min(1)
    .describe(
      "Harness id as listed by list_sessions, e.g. the orchestrator's own",
    ),
  cwd: z.string().min(1).describe("Absolute path of the project folder"),
  title: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .describe("Stable worker name, usually the project name"),
  profile: z.string().optional().describe("Profile name of that harness"),
  host: z
    .string()
    .optional()
    .describe(
      "Device name from list_sessions `host` to open the worker on another Atrix device; omit for this device",
    ),
})

export type OpenArgs = z.infer<typeof openArgs>

const letter = z.object({
  from: z.string(),
  sender: z.string(),
  to: z.string(),
  thread: z.string().optional(),
  refs: z.array(z.string()),
  text: z.string(),
})

const request = <Op extends string, Shape extends z.ZodRawShape>(
  op: Op,
  shape: Shape,
) => z.object({ op: z.literal(op), ...shape })

const named = { name: z.string() }

const statement = {
  name: z.string(),
  sql: z.string(),
  params: z.array(z.unknown()),
}

const datasourceRequest = z.discriminatedUnion("op", [
  request("ds.list", {}),
  request("ds.create", named),
  request("ds.delete", named),
  request("ds.tables", named),
  request("ds.query", statement),
  request("ds.execute", statement),
  request("ds.knowledge.get", {}),
  request("ds.knowledge.set", { name: z.string(), on: z.boolean() }),
])

export type DatasourceRequest = z.infer<typeof datasourceRequest>

const session = { sessionId: z.string() }

const harness = { harness: z.string() }

const device = { device: z.string(), user: z.string().optional() }

export const hostRequest = z.discriminatedUnion("op", [
  ...datasourceRequest.options,
  request("state", {}),
  request("session.seen", { ...session, turn: z.number().int() }),
  request("mail.sessions", {}),
  request("mail.post", { letter }),
  request("mail.notice", { to: z.string(), text: z.string() }),
  request("mail.open", {
    caller: z.string(),
    args: openArgs.omit({ host: true }),
  }),
  request("mail.close", { caller: z.string(), session: z.string() }),
  request("fs.browse", { path: z.string() }),
  request("fs.git", { path: z.string() }),
  request("git.run", { path: z.string(), action: gitAction }),
  request("list", harness),
  request("new", { ...harness, cwd: z.string() }),
  request("load", {
    ...harness,
    ...session,
    cwd: z.string(),
    title: z.string().optional(),
    reopen: z.boolean().optional(),
  }),
  request("prompt", {
    ...session,
    text: z.string(),
    attachments: z.array(attachment),
  }),
  request("cancel", session),
  request("close", session),
  request("speech.stt", { audio: z.string(), mime: z.string() }),
  request("speech.tts", { text: z.string() }),
  request("rename", { ...session, title: z.string() }),
  request("permit", { ...session, optionId: z.string().nullable() }),
  request("attach", session),
  request("press", { ...session, strokes: z.array(stroke).min(1).max(20) }),
  request("agent.read", { ...session, agentId: z.string() }),
  request("recall", session),
  request("agent.send", {
    ...session,
    description: z.string().min(1),
    text: z.string().min(1),
  }),
  request("answer", {
    ...session,
    toolId: z.string(),
    answers: z.array(
      z.object({
        picks: z.array(z.number().int().min(0)),
        text: z.string().optional(),
      }),
    ),
  }),
  request("option", { ...session, configId: z.string(), value: z.string() }),
  request("harness.toggle", { ...harness, enabled: z.boolean() }),
  request("harness.provider", {
    ...harness,
    provider: providerChoice.nullable(),
  }),
  request("harness.detect", { force: z.boolean().optional() }),
  request("harness.install", harness),
  request("harness.uninstall", harness),
  request("harness.global", { project: z.string().nullable() }),
  request("harness.warm", harness),
  request("agent.compose", {
    agent: z.string(),
    name: z.string(),
    composition,
  }),
  request("profile.remove", harness),
  request("kg.list", {}),
  request("kg.canvases", {}),
  request("kg.folders", {}),
  request("kg.apps", {}),
  request("kg.object.read", { key: z.string() }),
  request("kg.object.write", {
    ...device,
    key: z.string(),
    etag: z.string().nullable(),
    value: z.unknown().optional(),
  }),
  request("kg.folder.create", { ...device, path: z.string() }),
  request("kg.remove", { ...device, path: z.string() }),
  request("kg.move", { ...device, from: z.string(), to: z.string() }),
  request("kg.canvas.read", { path: z.string() }),
  request("kg.canvas.save", {
    ...device,
    path: z.string(),
    etag: z.string().nullable(),
    canvas,
  }),
  request("kg.read", { ref: z.string(), versionId: z.string().optional() }),
  request("kg.create", {
    ...device,
    path: z.string(),
    fields: editable,
    body: z.string(),
  }),
  request("kg.update", {
    ...device,
    ref: z.string(),
    etag: z.string(),
    patch: z.object({
      fields: editablePatch.optional(),
      body: z.string().optional(),
    }),
  }),
  request("kg.history", { ref: z.string() }),
  request("kg.trash", {}),
  request("kg.restore", {
    ...device,
    ref: z.string(),
    versionId: z.string(),
  }),
  request("kg.revert", {
    ...device,
    ref: z.string(),
    versionId: z.string(),
    etag: z.string(),
  }),
])

export type HostRequest = z.infer<typeof hostRequest>

export type HostEvent =
  | { type: "state"; state: HostState }
  | { type: "update"; sessionId: string; update: SessionUpdate }
  | { type: "patch"; sessionId: string; patch: Patch }
  | { type: "view"; view: SessionView }
  | { type: "kg"; change: Change }
  | { type: "ds"; name: string | null }
  | { type: "install"; harness: string; line: string }

export type Answers = {
  state: HostState
  "session.seen": null
  "mail.sessions": Reachable[]
  "mail.post": { thread: string; queued: boolean }
  "mail.notice": null
  "mail.open": { id: string; title: string; reopened: boolean }
  "mail.close": { closed: string; title: string }
  "fs.browse": Browse
  "fs.git": { remote: string | null } | null
  "git.run": string
  list: Listed[]
  new: SessionView
  load: SessionView
  prompt: null
  cancel: null
  close: null
  "speech.stt": { text: string }
  "speech.tts": { audio: string; mime: string }
  rename: null
  permit: null
  press: null
  "agent.read": ChatItem[]
  recall: string[]
  "agent.send": null
  attach: null
  answer: null
  option: null
  "harness.toggle": null
  "harness.provider": null
  "harness.detect": null
  "harness.install": null
  "harness.uninstall": null
  "harness.global": GlobalItems
  "harness.warm": null
  "agent.compose": string
  "profile.remove": null
  "kg.list": Entry[]
  "kg.canvases": CanvasEntry[]
  "kg.folders": string[]
  "kg.apps": CanvasEntry[]
  "kg.object.read": StoredObject | null
  "kg.object.write": WrittenObject
  "kg.folder.create": null
  "kg.remove": null
  "kg.move": null
  "kg.canvas.read": LoadedCanvas
  "kg.canvas.save": SavedCanvas
  "kg.read": Loaded
  "kg.create": Saved
  "kg.update": Saved
  "kg.history": Version[]
  "kg.trash": Trashed[]
  "kg.restore": Saved
  "kg.revert": Saved
  "ds.list": string[]
  "ds.create": null
  "ds.delete": null
  "ds.tables": string[]
  "ds.query": Rows
  "ds.execute": Executed
  "ds.knowledge.get": string[]
  "ds.knowledge.set": null
}

export type Op = HostRequest["op"]

export type RequestOf<K extends Op> = {
  [P in K]: Extract<HostRequest, { op: P }>
}[K]

export type Answer<R extends HostRequest> = Answers[R["op"]]

export type Handlers<K extends Op = Op> = {
  [P in K]: (request: RequestOf<P>) => Promise<Answers[P]>
}

export type HostCall = <K extends Op>(
  request: RequestOf<K>,
) => Promise<Answers[K]>

export type Reply<T = unknown> =
  | { ok: true; value?: T }
  | { ok: false; error: string }

export const replyOf = <T>(schema: z.ZodType<T>) =>
  z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), value: schema }),
    z.object({ ok: z.literal(false), error: z.string() }),
  ])

export const reply = replyOf(z.unknown())

export const lockKinds = ["pin", "pattern"] as const

export type LockKind = (typeof lockKinds)[number]

const lockSecret = z.object({
  kind: z.enum([...lockKinds, "none"]),
  salt: z.string(),
  hash: z.string(),
  at: z.number(),
})

export type LockSecret = z.infer<typeof lockSecret>

export const frame = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), event: z.custom<HostEvent>() }),
  z.object({
    kind: z.literal("gateways"),
    gateways: z.array(gateway),
    lock: lockSecret.optional(),
  }),
  z.object({ kind: z.literal("rename"), name: z.string().trim().min(1) }),
])

export type Frame = z.infer<typeof frame>

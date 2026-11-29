import * as acp from "@agentclientprotocol/sdk"
import { native } from "@atrix/core/native.ts"
import { m } from "@atrix/i18n/messages.js"
import { getVersion } from "@tauri-apps/api/app"
import { Channel } from "@tauri-apps/api/core"
import { plainTitle } from "#lib/chat/tags.ts"
import type {
  Attachment,
  ConfigChoice,
  Listed,
  Skipped,
  StoredAttachment,
} from "#lib/p2p/protocol.ts"
import {
  type HarnessSession,
  type Spec,
  sessionOf,
  spawnHarness,
} from "./harnesses.ts"
import { timed } from "./timing.ts"

type Frame = { type: "message"; message: acp.AnyMessage } | { type: "exit" }

export type Conn = {
  agent: acp.ClientContext
  info: { name: string; version: string } | null
  load: boolean
  list: boolean
  resume: boolean
  image: boolean
  embedded: boolean
  http: boolean
  session: HarnessSession
  skipped: Skipped[]
}

export type AgentEvents = {
  update: (sessionId: string, update: acp.SessionUpdate) => void
  permission: (
    params: acp.RequestPermissionRequest,
    signal: AbortSignal,
  ) => Promise<acp.RequestPermissionResponse>
  closed: () => void
}

const LIST_PAGES = 20

let version: Promise<string> | null = null

const versionOf = () => {
  version ??= getVersion()

  return version
}

const MISSING_CWD = "`cwd` does not exist"

const spawnAgent = async (key: string, spec: Spec) => {
  let reader: ReadableStreamDefaultController<acp.AnyMessage> | undefined

  const readable = new ReadableStream<acp.AnyMessage>({
    start: controller => {
      reader = controller
    },
  })

  const channel = new Channel<Frame>(frame => {
    if (frame.type === "message") {
      reader?.enqueue(frame.message)
    } else {
      reader?.close()
      reader = undefined
    }
  })

  const writable = new WritableStream<acp.AnyMessage>({
    write: message => native("agent_send", { key, message }),
  })

  const skipped = await spawnHarness(key, spec, channel)
  const stream: acp.Stream = { readable, writable }

  return { stream, skipped }
}

export const connectAgent = async (
  key: string,
  spec: Spec,
  on: AgentEvents,
): Promise<Conn> => {
  const spawning = performance.now()
  const { stream, skipped } = await spawnAgent(key, spec)

  timed("start", spawning, key)

  const connection = acp
    .client({ name: "Atrix" })
    .onNotification(acp.methods.client.session.update, ({ params }) =>
      on.update(params.sessionId, params.update),
    )
    .onRequest(
      acp.methods.client.session.requestPermission,
      ({ params, signal }) => on.permission(params, signal),
    )
    .connect(stream)

  connection.closed.finally(on.closed)

  const initializing = performance.now()
  const init = await connection.agent.request(acp.methods.agent.initialize, {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: {
      fs: { readTextFile: false, writeTextFile: false },
      terminal: false,
      session: { notices: {} },
    },
    clientInfo: { name: "Atrix", version: await versionOf() },
  })
  const caps = init.agentCapabilities

  timed("initialize", initializing, key)

  return {
    agent: connection.agent,
    info: init.agentInfo
      ? { name: init.agentInfo.name, version: init.agentInfo.version }
      : null,
    load: !!caps?.loadSession,
    list: !!caps?.sessionCapabilities?.list,
    resume: !!caps?.sessionCapabilities?.resume,
    image: !!caps?.promptCapabilities?.image,
    embedded: !!caps?.promptCapabilities?.embeddedContext,
    http: !!caps?.mcpCapabilities?.http,
    session: await sessionOf(key, caps ?? {}),
    skipped,
  }
}

export const listSessions = async (conn: Conn): Promise<Listed[]> => {
  const sessions: acp.SessionInfo[] = []
  let cursor: string | null = null

  for (let page = 0; page < LIST_PAGES; page++) {
    const result: acp.ListSessionsResponse = await conn.agent.request(
      acp.methods.agent.session.list,
      cursor ? { cursor } : {},
    )

    sessions.push(...result.sessions)
    cursor = result.nextCursor ?? null

    if (!cursor) {
      break
    }
  }

  return sessions.map(s => ({
    sessionId: s.sessionId,
    cwd: s.cwd,
    title: plainTitle(s.title ?? ""),
    updatedAt: s.updatedAt ?? null,
  }))
}

export const choicesOf = (config: acp.SessionConfigOption[]): ConfigChoice[] =>
  config.flatMap(o =>
    o.type === "select"
      ? [
          {
            id: o.id,
            name: o.name,
            category: o.category ?? null,
            current: String(o.currentValue),
            values: o.options
              .flatMap(v => ("group" in v ? v.options : [v]))
              .map(v => ({ value: v.value, name: v.name })),
          },
        ]
      : [],
  )

export const folderError = (e: unknown, cwd: string) =>
  e instanceof Error && e.message.includes(MISSING_CWD)
    ? new Error(m.error_folder_missing({ path: cwd }))
    : e

const attachmentBlock = (conn: Conn, a: StoredAttachment): acp.ContentBlock => {
  if (a.kind === "image") {
    if (!conn.image) {
      throw new Error(m.error_attachment_image({ name: a.name }))
    }

    return { type: "image", data: a.data, mimeType: a.mimeType }
  }

  if (conn.embedded) {
    return {
      type: "resource",
      resource: {
        uri: `attachment:///${encodeURIComponent(a.name)}`,
        mimeType: a.mimeType,
        text: a.text,
      },
    }
  }

  return { type: "text", text: `${a.name}\n\n${a.text}` }
}

export const promptBlocks = (
  conn: Conn,
  text: string,
  attachments: StoredAttachment[],
): acp.ContentBlock[] => [
  ...(text ? [{ type: "text" as const, text }] : []),
  ...attachments.map(a => attachmentBlock(conn, a)),
]

export const storeAttachment = async (
  a: Attachment,
): Promise<StoredAttachment> => {
  if (a.kind !== "file") {
    return a
  }

  const path = await native<string>("save_attachment", {
    name: a.name,
    data: a.data,
  })

  return {
    kind: "text",
    name: a.name,
    mimeType: "text/plain",
    text: `Attached file ${a.name} is saved at ${path}`,
  }
}

export const RESOURCE_NOT_FOUND = -32002

export const failureText = (e: unknown) => {
  if (!(e instanceof Error)) {
    return String(e)
  }

  const data = e instanceof acp.RequestError ? e.data : undefined

  return data === undefined ? e.message : `${e.message} ${JSON.stringify(data)}`
}

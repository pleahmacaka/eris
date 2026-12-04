import { m } from "@atrix/i18n/messages.js"
import type { Attachment } from "#lib/p2p/protocol.ts"

const MAX_BYTES = 10 * 1024 * 1024

export const isImage = (file: File) => file.type.startsWith("image/")

const checkSize = (file: File) => {
  if (file.size > MAX_BYTES) {
    throw new Error(m.error_attachment_size({ name: file.name }))
  }
}

const kindOf = async (file: File): Promise<Attachment["kind"]> => {
  if (isImage(file)) {
    return "image"
  }

  return (await file.text()).includes("\u0000") ? "file" : "text"
}

const base64Of = async (file: File) =>
  new Uint8Array(await file.arrayBuffer()).toBase64()

export const toAttachment = async (file: File): Promise<Attachment> => {
  checkSize(file)

  const kind = await kindOf(file)

  if (kind === "text") {
    return {
      kind,
      name: file.name,
      mimeType: file.type || "text/plain",
      text: await file.text(),
    }
  }

  return {
    kind,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    data: await base64Of(file),
  }
}

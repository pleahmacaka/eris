import { ClientEvent, type MatrixClient, type MatrixEvent } from "matrix-js-sdk"
import { parseMxc } from "#lib/matrix/media.js"

export const BLOCKED_DOMAINS_TYPE = "com.arixlab.eris.blocked_domains"

export const normalizeDomain = (input: string) => {
  const value = input.trim().toLowerCase()

  if (value === "") {
    return null
  }

  try {
    const host = new URL(value.includes("://") ? value : `https://${value}`)
      .hostname

    return host.includes(".") ? host : null
  } catch {
    return null
  }
}

export const matchesDomain = (host: string, domains: readonly string[]) => {
  const name = host.toLowerCase()

  return domains.some(domain => name === domain || name.endsWith(`.${domain}`))
}

const readDomains = (content: unknown) => {
  const domains = (content as { domains?: unknown } | undefined)?.domains

  return Array.isArray(domains)
    ? domains.filter((domain): domain is string => typeof domain === "string")
    : []
}

class BlocklistStore {
  domains = $state.raw<string[]>([])

  private client: MatrixClient | null = null
  private release: (() => void) | null = null

  attach(client: MatrixClient) {
    const sync = (event: MatrixEvent) => {
      if (event.getType() === BLOCKED_DOMAINS_TYPE) {
        this.domains = readDomains(event.getContent())
      }
    }

    this.client = client
    this.domains = readDomains(
      client.getAccountData(BLOCKED_DOMAINS_TYPE)?.getContent(),
    )
    client.on(ClientEvent.AccountData, sync)
    this.release = () => client.off(ClientEvent.AccountData, sync)
  }

  detach() {
    this.release?.()
    this.release = null
    this.client = null
    this.domains = []
  }

  blocksUrl(href: string) {
    try {
      return matchesDomain(new URL(href).hostname, this.domains)
    } catch {
      return false
    }
  }

  blocksMxc(mxc: string | null | undefined) {
    const server = parseMxc(mxc)?.server.split(":")[0]

    return server ? matchesDomain(server, this.domains) : false
  }

  add(domain: string) {
    return this.save([...new Set([...this.domains, domain])])
  }

  remove(domain: string) {
    return this.save(this.domains.filter(other => other !== domain))
  }

  private async save(domains: string[]) {
    const client = this.client

    if (!client) {
      return
    }

    this.domains = domains
    await client.setAccountData(BLOCKED_DOMAINS_TYPE, { domains })
  }
}

export const blocklistStore = new BlocklistStore()

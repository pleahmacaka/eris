import { desktop, platform } from "@eris/core/platform.ts"
import { settings } from "@eris/core/store/settings.svelte.ts"
import { listen } from "@tauri-apps/api/event"
import { SvelteMap } from "svelte/reactivity"
import { type NetEvent, type Pairing, type Peer, transport } from "./net.ts"

const PAIR_MINUTES = 5

type RosterEvent = Extract<NetEvent, { type: "peers" | "paired" }>

type Rename = { kind: "rename"; name: string }

const me = () => ({ name: settings.deviceName, platform, host: desktop })

const renameOf = (data: string) => {
  try {
    const frame: Partial<Rename> = JSON.parse(data)

    return frame.kind === "rename" && typeof frame.name === "string"
      ? frame.name.trim()
      : ""
  } catch {
    return ""
  }
}

class Roster {
  peers = new SvelteMap<string, Peer>()

  pairing = $state<Pairing | null>(null)

  started = $state(false)

  start = () =>
    transport.start(me(), event => {
      if (event.type !== "data") {
        return
      }

      const name = renameOf(event.data)

      if (name) {
        this.rename(name)
      }
    })

  watch = () => {
    const stop = listen<RosterEvent>("net-roster", ({ payload }) => {
      if (payload.type === "peers") {
        this.#take(payload.peers)
      } else {
        this.pairing = null
      }
    })

    stop
      .then(() => transport.roster())
      .then(peers => peers && this.#take(peers))
      .catch(() => {})

    return () => {
      stop.then(unlisten => unlisten())
    }
  }

  issue = async () => {
    this.pairing = await transport.issue(PAIR_MINUTES)
  }

  closePairing = async () => {
    this.pairing = null
    await transport.cancel().catch(() => {})
  }

  connect = async (code: string) => {
    await transport.join(code.trim())
  }

  unpair = (id: string) => transport.unpair(id)

  renamePeer = (id: string, name: string) =>
    transport.send(
      id,
      JSON.stringify({ kind: "rename", name } satisfies Rename),
    )

  rename = (name: string) => {
    settings.setName(name)
    transport.info(me()).catch(() => {})
  }

  #take = (peers: Peer[]) => {
    this.started = true
    this.peers.clear()

    for (const peer of peers) {
      if (!peer.removed) {
        this.peers.set(peer.id, peer)
      }
    }
  }
}

export const roster = new Roster()

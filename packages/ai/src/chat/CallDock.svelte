<script lang="ts">
import { desktop } from "@atrix/core/platform.ts"
import { hostById } from "@atrix/host/p2p/hosts.svelte.ts"
import { openConversation } from "@atrix/host/store/nav.svelte.ts"
import { panes } from "@atrix/host/store/panes.svelte.ts"
import { bubble, type CallSync, callState, folded, palette, replyOf } from "@atrix/host/voice/call.svelte.ts"
import { CHAT_HOST, chatViewOf } from "@atrix/host/voice/chatCall.ts"
import { conversation } from "@atrix/host/voice/conversation.svelte.ts"
import { mirrorCall } from "@atrix/host/voice/overlay.svelte.ts"
import { voice } from "@atrix/host/voice/voice.svelte.ts"
import { untrack } from "svelte"
import CallBubble from "./CallBubble.svelte"

const host = $derived(conversation.host ? hostById(conversation.host) : undefined)

const view = $derived(
  !conversation.owner
    ? undefined
    : conversation.host === CHAT_HOST
      ? chatViewOf(conversation.owner)
      : host?.views[conversation.owner],
)

const call = $derived(callState(view?.running ?? false, view?.items ?? []))

let was = false

$effect(() => {
  const now = view?.running ?? false
  const reply = replyOf(view?.items ?? [])

  untrack(() => {
    if (!conversation.owner) {
      return
    }

    if (now && !was) {
      voice.stopSpeaking()
      voice.begin()
    }

    if (now || was) {
      conversation.replied()
      voice.feed(reply, !now)
    }
  })

  was = now
})

const open = () => {
  const owner = conversation.owner
  const hostId = conversation.host

  if (!owner || !hostId) {
    return
  }

  if (hostId === CHAT_HOST) {
    openConversation({ kind: "chat", id: owner })

    return
  }

  const leaf = panes.leaves.find(
    l => l.current?.kind === "session" && l.current.id === owner,
  )

  if (leaf) {
    panes.focus(leaf.id)
    openConversation(leaf.current)
  } else {
    openConversation({ kind: "session", host: hostId, id: owner })
  }
}

const toggleMute = () => conversation.setMuted(!conversation.muted)

let box = $state<HTMLElement>()

let grab = { left: 0, top: 0, width: 0, height: 0 }

const spot = $derived(bubble.get("app") ?? { x: 1, y: 1 })

const clamp = (n: number) => Math.min(1, Math.max(0, n))

const dragStart = () => {
  const rect = box?.getBoundingClientRect()

  if (rect) {
    grab = rect
  }
}

const drag = (dx: number, dy: number) => {
  bubble.set("app", {
    x: clamp((grab.left + dx) / (innerWidth - grab.width)),
    y: clamp((grab.top + dy) / (innerHeight - grab.height)),
  })
}

const collapsed = $derived(folded.get("bubble"))

const toggle = () => folded.set("bubble", !collapsed)

const payload = (): CallSync => ({
  call,
  collapsed,
  theme: palette.dark ? "atrix-dark" : "atrix-light",
  ink: palette.ink,
})

if (desktop) {
  mirrorCall(payload, { mute: toggleMute, end: conversation.end, open, toggle })
}
</script>

{#if conversation.owner && conversation.shown === 0}
  <div
    bind:this={box}
    class="fixed z-40"
    style:left="{spot.x * 100}%"
    style:top="{spot.y * 100}%"
    style:translate="-{spot.x * 100}% -{spot.y * 100}%"
  >
    <div class="p-4">
      <CallBubble
        {call}
        {collapsed}
        onToggle={toggle}
        onOpen={open}
        onMute={toggleMute}
        onEnd={conversation.end}
        onDragStart={dragStart}
        onDrag={drag}
      />
    </div>
  </div>
{/if}

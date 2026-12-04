<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import { Attempt } from "@atrix/ui/attempt.svelte.ts"
import ConfirmButton from "@atrix/ui/ConfirmButton.svelte"
import CopyButton from "@atrix/ui/CopyButton.svelte"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import IconButton from "@atrix/ui/IconButton.svelte"
import { motion } from "@atrix/ui/motion.ts"
import Section from "@atrix/ui/Section.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"
import Icon from "@iconify/svelte"
import encodeQR from "qr"
import { onDestroy } from "svelte"
import { slide } from "svelte/transition"
import type { Peer } from "#lib/p2p/net.ts"
import { sync } from "#lib/p2p/sync.svelte.ts"
import JoinForm from "./JoinForm.svelte"
import type { PairSource } from "./roster.svelte.ts"

let { source = sync }: { source?: PairSource } = $props()

const QR_SCALE = 8

const attempt = new Attempt()

let now = $state(Date.now())

const timer = setInterval(() => {
  now = Date.now()
}, 1000)

onDestroy(() => clearInterval(timer))

const remaining = $derived.by(() => {
  const left = Math.max(0, (source.pairing?.expires ?? now) - now)
  const total = Math.floor(left / 1000)
  const pad = (n: number) => String(n).padStart(2, "0")

  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
})

$effect(() => {
  if (source.pairing && source.pairing.expires <= now) {
    source.closePairing()
  }
})

const qr = $derived(
  source.pairing
    ? encodeQR(source.pairing.code, "data-url", { scale: QR_SCALE })
    : null,
)

const PLATFORMS: Record<string, () => string> = {
  windows: m.platform_windows,
  macos: m.platform_macos,
  linux: m.platform_linux,
  android: m.platform_android,
  ios: m.platform_ios,
  web: m.platform_web,
}

const ICONS: Record<string, string> = {
  android: "lucide:smartphone",
  ios: "lucide:smartphone",
  web: "lucide:globe",
}

const stamp = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
})

const peers = $derived(
  [...source.peers.values()].toSorted(
    (a, b) => Number(b.online) - Number(a.online) || b.seen - a.seen,
  ),
)

let renaming = $state<{ id: string; value: string } | null>(null)

const commitRename = () => {
  const current = renaming
  const name = current?.value.trim()

  renaming = null

  if (!current || !name || name === source.peers.get(current.id)?.name) {
    return
  }

  attempt.run(() => source.renamePeer(current.id, name))
}

const status = (peer: Peer) =>
  peer.online
    ? m.peer_online()
    : peer.seen
      ? m.peer_seen({ time: stamp.format(peer.seen) })
      : m.peer_offline()
</script>

<div class="flex flex-col gap-6">
  <Section>
    <SettingRow title={m.sync_issue()} tip={m.sync_issue_tip()}>
      <IconButton
        icon={source.pairing ? "lucide:refresh-cw" : "lucide:ticket-plus"}
        label={source.pairing ? m.sync_reissue() : m.sync_issue_button()}
        tone="primary"
        disabled={attempt.busy}
        onclick={() => attempt.run(() => source.issue())}
      />
    </SettingRow>
    {#if source.pairing && qr}
      <div
        transition:slide={{ duration: motion(140) }}
        class="flex flex-col items-center gap-3 pb-4"
      >
        <img
          src={qr}
          alt={m.pair_qr()}
          class="size-48 rounded-box bg-white p-2"
        />
        <div class="flex w-full items-center gap-2">
          <code
            class="min-w-0 flex-1 rounded-field border border-base-300 bg-base-100 px-3 py-2 text-xs break-all select-all"
          >
            {source.pairing.code}
          </code>
          <CopyButton text={source.pairing.code} />
        </div>
        <div
          class="flex w-full items-center gap-2 text-xs text-base-content/60"
        >
          <Icon icon="lucide:hourglass" class="size-4" />
          <span class="flex-1 tabular-nums">
            {m.sync_expires_in({ remaining })}
          </span>
          <IconButton
            icon="lucide:trash-2"
            label={m.sync_discard()}
            size="xs"
            onclick={() => source.closePairing()}
          />
        </div>
      </div>
    {/if}
  </Section>
  <Section icon="lucide:link" title={m.pair_join()}>
    <div class="py-3">
      <JoinForm connect={source.connect} />
    </div>
  </Section>
  <Section icon="lucide:radio-tower" title={m.sync_devices()}>
    <ul class="flex flex-col gap-2 py-2 text-sm">
      {#each peers as peer (peer.id)}
        <li class="flex items-center gap-2">
          <Icon
            icon={ICONS[peer.platform] ?? "lucide:monitor"}
            class={[
              "size-4 shrink-0",
              peer.online ? "text-success" : "text-base-content/40",
            ]}
          />
          <div class="flex min-w-0 flex-1 flex-col">
            {#if renaming?.id === peer.id}
              <input
                class="input input-xs w-full"
                aria-label={m.menu_rename()}
                bind:value={renaming.value}
                onkeydown={e => {
                  if (e.key === "Enter" && !e.isComposing) {
                    commitRename()
                  } else if (e.key === "Escape") {
                    e.preventDefault()
                    renaming = null
                  }
                }}
                onblur={commitRename}
                {@attach node => node.focus()}
              />
            {:else}
              <span class="truncate" title={peer.name}>{peer.name}</span>
            {/if}
            <span class="truncate text-xs text-base-content/60">
              {PLATFORMS[peer.platform]?.() ?? peer.platform}
              {peer.host ? m.sync_peer_host() : ""}
            </span>
          </div>
          <span
            class={[
              "badge badge-sm whitespace-nowrap",
              peer.online ? "badge-success badge-soft" : "badge-ghost",
            ]}
          >
            {status(peer)}
          </span>
          {#if peer.online}
            <IconButton
              icon="lucide:pencil"
              label={m.menu_rename()}
              size="xs"
              onclick={() => (renaming = { id: peer.id, value: peer.name })}
            />
          {/if}
          <ConfirmButton
            icon="lucide:unlink"
            label={m.peer_unpair()}
            confirm={m.peer_unpair_confirm({ name: peer.name })}
            class="btn-xs"
            onconfirm={() => attempt.run(() => source.unpair(peer.id))}
          />
        </li>
      {:else}
        <li>
          <EmptyState icon="lucide:wifi-off" text={m.sync_no_devices()} />
        </li>
      {/each}
    </ul>
  </Section>
</div>
<ErrorAlert message={attempt.failure} />

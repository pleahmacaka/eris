<script lang="ts">
import Icon from "@iconify/svelte"
import { scale } from "svelte/transition"
import { contextMenu } from "#lib/attachments/contextMenu.js"
import { tooltip } from "#lib/attachments/tooltip.js"
import AudioToggle from "#lib/components/call/AudioToggle.svelte"
import Backdrop from "#lib/components/chat/Backdrop.svelte"
import Avatar from "#lib/components/ui/Avatar.svelte"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import { GROUP_CALL_UNSUPPORTED } from "#lib/matrix/errors.js"
import type { RoomDigest } from "#lib/matrix/rooms.js"
import { userSections } from "#lib/menu/actions.js"
import { duration, QUICK_MS } from "#lib/motion/durations.js"
import { chatStore } from "#lib/store/chat.svelte.js"
import { groupCallStore } from "#lib/store/groupCall.svelte.js"
import { profileCardStore } from "#lib/store/profileCard.svelte.js"
import { sessionStore } from "#lib/store/session.svelte.js"

let { room }: { room: RoomDigest } = $props()

const joined = $derived(groupCallStore.roomId === room.id)
const connected = $derived(joined && groupCallStore.phase === "connected")
const busy = $derived(joined && !connected && groupCallStore.phase !== "idle")
const tiles = $derived(
  joined
    ? groupCallStore.participants
    : room.callMembers.map(member => ({
        key: `${member.userId}:${member.deviceId}`,
        userId: member.userId,
        name: member.name,
        avatarUrl: member.avatarUrl,
        me: false,
        connected: true,
        speaking: false,
        muted: false,
      })),
)
const leaveLabel = $derived(i18n.t("voice.stage.leave"))

const join = () => {
  const client = sessionStore.client
  const target = chatStore.roomById(room.id)

  if (client && target) {
    void groupCallStore.join(client, target)
  }
}
</script>

<section
  class="relative isolate flex shrink-0 flex-col items-center gap-5 overflow-hidden border-base-content/10 border-b px-4 py-6"
  aria-label={i18n.t("voice.stage.label")}
>
  <Backdrop strength="faint" />

  <p class="flex items-center gap-2 font-medium text-muted text-sm" role="status">
    {#if busy}
      <span class="loading loading-spinner loading-xs"></span>
    {:else if connected}
      <span class="status status-success" aria-hidden="true"></span>
    {/if}
    {i18n.t(
      joined
        ? groupCallStore.label
        : tiles.length > 0
          ? "voice.stage.inProgress"
          : "voice.phase.idle",
    )}
  </p>

  {#if groupCallStore.error && groupCallStore.errorRoomId === room.id}
    <p class="text-center text-error text-sm" role="alert">{i18n.text(groupCallStore.error)}</p>
  {/if}

  {#if tiles.length > 0}
    <ul class="flex w-full flex-wrap justify-center gap-3" aria-label={i18n.t("voice.stage.participants")}>
      {#each tiles as tile (tile.key)}
        <li transition:scale={{ start: 0.9, duration: duration(QUICK_MS) }}>
          <button
            type="button"
            class={[
              "relative grid aspect-video w-48 cursor-pointer place-items-center rounded-box border bg-base-100 pb-6 transition",
              tile.speaking ? "border-success" : "border-base-content/10 hover:border-base-content/25",
              !tile.connected && "opacity-60",
            ]}
            onclick={event => profileCardStore.open(tile.userId, event.currentTarget)}
            {@attach contextMenu(() => userSections(tile, false))}
          >
            <Avatar
              name={tile.name}
              mxc={tile.avatarUrl}
              size="lg"
              tone={tile.me ? "primary" : "neutral"}
              class={[
                "ring-2 ring-offset-2 ring-offset-base-100 transition",
                tile.speaking ? "ring-success" : "ring-transparent",
              ]}
            />
            {#if !tile.connected}
              <span class="badge badge-ghost badge-xs absolute end-2 top-2 whitespace-nowrap">
                {i18n.t("voice.stage.waiting")}
              </span>
            {/if}
            <span class="absolute inset-x-2 bottom-2 flex">
              <span class="flex min-w-0 items-center gap-1 rounded-field bg-base-300/80 px-1.5 py-0.5 text-xs">
                {#if tile.muted}
                  <Icon icon="lucide:mic-off" class="size-3 shrink-0 text-error" />
                {/if}
                <span class="truncate" {@attach tooltip(tile.name)}>
                  {tile.me ? i18n.t("voice.stage.me", { name: tile.name }) : tile.name}
                </span>
              </span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <span class="grid size-14 place-items-center rounded-full bg-base-content/5" aria-hidden="true">
      <Icon icon="lucide:volume-2" class="size-6 text-muted" />
    </span>
  {/if}

  <div class="flex flex-wrap items-center justify-center gap-3">
    {#if joined}
      {#if !groupCallStore.canPlayAudio}
        <button type="button" class="btn rounded-full" onclick={() => groupCallStore.startAudio()}>
          <Icon icon="lucide:volume-2" class="size-4" />
          {i18n.t("voice.stage.enableAudio")}
        </button>
      {/if}
      <AudioToggle
        kind="mic"
        round
        off={groupCallStore.muted}
        disabled={!connected}
        onclick={() => groupCallStore.toggleMute()}
      />
      <AudioToggle
        kind="speaker"
        round
        off={groupCallStore.deafened}
        disabled={!connected}
        onclick={() => groupCallStore.toggleDeafen()}
      />
      <button
        type="button"
        class="btn btn-circle btn-error"
        aria-label={leaveLabel}
        {@attach tooltip(leaveLabel)}
        disabled={groupCallStore.phase === "leaving"}
        onclick={() => groupCallStore.leave()}
      >
        <Icon icon="lucide:phone-off" class="size-5" />
      </button>
    {:else if groupCallStore.support === "unavailable"}
      <p class="text-center text-muted text-sm">{i18n.text(GROUP_CALL_UNSUPPORTED)}</p>
    {:else}
      <button
        type="button"
        class="btn btn-success rounded-full px-6"
        disabled={groupCallStore.support !== "available"}
        onclick={join}
      >
        {#if groupCallStore.support === "checking"}
          <span class="loading loading-spinner loading-xs"></span>
        {:else}
          <Icon icon="lucide:phone" class="size-4" />
        {/if}
        {i18n.t("voice.stage.join")}
      </button>
    {/if}
  </div>
</section>

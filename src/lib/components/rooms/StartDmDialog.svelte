<script lang="ts">
import Icon from "@iconify/svelte"
import Avatar from "#lib/components/ui/Avatar.svelte"
import Dialog from "#lib/components/ui/Dialog.svelte"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import type { Message } from "#lib/i18n/translate.js"
import { errorCode, roomError } from "#lib/matrix/errors.js"
import type { FriendDigest } from "#lib/matrix/friends.js"
import { parseUserIds } from "#lib/matrix/session.js"
import { channelsPath } from "#lib/routes.js"
import { chatStore } from "#lib/store/chat.svelte.js"
import { goto } from "$app/navigation"

let { open, onclose }: { open: boolean; onclose: () => void } = $props()

let userId = $state("")
let busy = $state(false)
let error = $state<Message | null>(null)

const userIds = $derived(parseUserIds(userId))
const needle = $derived(userId.trim().toLocaleLowerCase())
const friends = $derived(
  chatStore.friends.filter(
    friend =>
      friend.state === "friend" &&
      (needle === "" ||
        friend.name.toLocaleLowerCase().includes(needle) ||
        friend.userId.toLocaleLowerCase().includes(needle)),
  ),
)
const invalid = $derived(
  userId.trim() !== "" && userIds === null && friends.length === 0,
)

const focus = (node: HTMLElement) => {
  node.focus()
}

const close = () => {
  userId = ""
  error = null
  onclose()
}

const openRoom = async (roomId: string | null) => {
  close()

  if (roomId) {
    await goto(channelsPath({ spaceId: null, roomId }))
  }
}

const submit = async (event: SubmitEvent) => {
  event.preventDefault()

  if (!userIds || busy) {
    return
  }

  busy = true
  error = null

  try {
    await openRoom(await chatStore.startDm(userIds))
  } catch (cause) {
    error = roomError(errorCode(cause))
  } finally {
    busy = false
  }
}

const pick = (friend: FriendDigest) => openRoom(friend.roomId)
</script>

<Dialog open={open} title={i18n.t("channels.dm.start")} onclose={close}>
  <form class="flex flex-col gap-2" onsubmit={submit}>
    <div class="join w-full">
      <input
        class="input join-item w-full"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        aria-label={i18n.t("friends.add.userId")}
        placeholder={i18n.t("rooms.dm.placeholder")}
        readonly={busy}
        bind:value={userId}
        {@attach focus}
      />
      <button
        type="submit"
        class="btn btn-primary btn-square join-item"
        aria-label={i18n.t("rooms.dm.start")}
        disabled={userIds === null || busy}
      >
        {#if busy}
          <span class="loading loading-spinner loading-sm"></span>
        {:else}
          <Icon icon="lucide:arrow-right" class="size-5 rtl:-scale-x-100" />
        {/if}
      </button>
    </div>
    <p class="text-muted text-xs">{i18n.t("rooms.dm.multipleHint")}</p>
    {#if error || invalid}
      <p class="text-error text-xs" role="alert">
        {error ? i18n.text(error) : i18n.t("rooms.userIds.invalid")}
      </p>
    {/if}
  </form>

  {#if friends.length > 0}
    <div class="flex flex-col gap-1">
      <p class="px-1 font-semibold text-subtle text-xs">{i18n.t("channels.friends")}</p>
      <ul class="flex max-h-72 flex-col overflow-y-auto">
        {#each friends as friend (friend.userId)}
          <li>
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-3 rounded-field px-2 py-2 text-start hover:bg-base-content/5"
              onclick={() => pick(friend)}
            >
              <Avatar name={friend.name} mxc={friend.avatarUrl} size="sm" />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate font-semibold text-sm">{friend.name}</span>
                <span class="truncate text-muted text-xs">{friend.userId}</span>
              </span>
              <Icon icon="lucide:message-circle" class="size-4 shrink-0 text-muted" />
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</Dialog>

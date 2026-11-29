<script lang="ts">
import Icon from "@iconify/svelte"
import { untrack } from "svelte"
import Avatar from "#lib/components/ui/Avatar.svelte"
import Dialog from "#lib/components/ui/Dialog.svelte"
import IconPicker from "#lib/components/ui/IconPicker.svelte"
import type { MessageKey } from "#lib/i18n/catalogs.js"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import type { Message } from "#lib/i18n/translate.js"
import { errorCode, roomError } from "#lib/matrix/errors.js"
import { parseRoomAddress, type RoomAddress } from "#lib/matrix/spaces.js"
import { type ChannelsRoute, channelsPath } from "#lib/routes.js"
import { chatStore, type PublicSpace } from "#lib/store/chat.svelte.js"
import { sessionStore } from "#lib/store/session.svelte.js"
import { goto } from "$app/navigation"

type Step = "main" | "create" | "explore"

type Props = { open: boolean; start?: Step; onclose: () => void }

let { open, start = "main", onclose }: Props = $props()

const TITLE: Record<Step, MessageKey> = {
  main: "rail.addServer",
  create: "rail.server.createTitle",
  explore: "rail.server.exploreTitle",
}

const SEARCH_DELAY_MS = 300

let step = $state<Step>("main")
let name = $state("")
let icon = $state<File | null>(null)
let address = $state("")
let query = $state("")
let spaces = $state.raw<PublicSpace[] | null>(null)
let busy = $state<string | null>(null)
let error = $state<Message | null>(null)

$effect(() => {
  if (open) {
    step = untrack(() => start)
  }
})

const parsed = $derived(parseRoomAddress(address))
const invalid = $derived(address.trim() !== "" && parsed === null)

const focus = (node: HTMLElement) => {
  node.focus()
}

const go = (next: Step) => {
  if (next === "create" && name === "") {
    name = i18n.t("rail.server.defaultName", { name: sessionStore.displayName })
  }

  error = null
  step = next
}

const close = () => {
  onclose()
  step = "main"
  name = ""
  icon = null
  address = ""
  query = ""
  spaces = null
  error = null
}

const run = async (
  key: string,
  action: () => Promise<ChannelsRoute | null>,
) => {
  if (busy !== null) {
    return
  }

  busy = key
  error = null

  try {
    const target = await action()

    close()

    if (target) {
      await goto(channelsPath(target))
    }
  } catch (cause) {
    error = roomError(errorCode(cause))
  } finally {
    busy = null
  }
}

const joinAddress = async (
  target: RoomAddress,
): Promise<ChannelsRoute | null> => {
  const joined = await chatStore.joinSpace(target)

  if (!joined) {
    return null
  }

  return joined.isSpace
    ? { spaceId: joined.id, roomId: null }
    : { spaceId: null, roomId: joined.id }
}

const submitJoin = (event: SubmitEvent) => {
  event.preventDefault()

  const target = parsed

  if (target) {
    void run("join", () => joinAddress(target))
  }
}

const submitCreate = (event: SubmitEvent) => {
  event.preventDefault()

  if (name.trim() !== "") {
    void run("create", async () => {
      const spaceId = await chatStore.createServer(name.trim(), icon)

      return spaceId ? { spaceId, roomId: null } : null
    })
  }
}

const enterSpace = (space: PublicSpace) =>
  run(space.id, () =>
    space.joined
      ? Promise.resolve({ spaceId: space.id, roomId: null })
      : joinAddress({ target: space.id, via: [] }),
  )

$effect(() => {
  if (step !== "explore") {
    return
  }

  const term = query
  const timer = setTimeout(async () => {
    try {
      const found = await chatStore.exploreSpaces(term)

      if (term === query) {
        spaces = found
      }
    } catch (cause) {
      error = roomError(errorCode(cause))
      spaces = []
    }
  }, SEARCH_DELAY_MS)

  return () => clearTimeout(timer)
})
</script>

{#snippet back()}
  <button
    type="button"
    class="btn btn-ghost btn-sm self-start gap-1.5 px-2"
    disabled={busy !== null}
    onclick={() => go("main")}
  >
    <Icon icon="lucide:arrow-left" class="size-4 rtl:-scale-x-100" />
    {i18n.t("ui.goBack")}
  </button>
{/snippet}

<Dialog {open} title={i18n.t(TITLE[step])} size={step === "explore" ? "medium" : "compact"} onclose={close}>
  {#if step === "main"}
    <form class="flex flex-col gap-2" onsubmit={submitJoin}>
      <p class="text-muted text-sm">{i18n.t("rail.server.joinHint")}</p>
      <div class="join w-full">
        <input
          class="input join-item w-full"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          aria-label={i18n.t("rail.server.address")}
          placeholder={i18n.t("rail.server.addressPlaceholder")}
          readonly={busy !== null}
          bind:value={address}
          {@attach focus}
        />
        <button
          type="submit"
          class="btn btn-primary btn-square join-item"
          aria-label={i18n.t("rail.server.join")}
          disabled={parsed === null || busy !== null}
        >
          {#if busy === "join"}
            <span class="loading loading-spinner loading-sm"></span>
          {:else}
            <Icon icon="lucide:arrow-right" class="size-5 rtl:-scale-x-100" />
          {/if}
        </button>
      </div>
      {#if error || invalid}
        <p class="text-error text-xs" role="alert">
          {error ? i18n.text(error) : i18n.t("rail.server.addressInvalid")}
        </p>
      {/if}
    </form>

    <div class="divider my-0 text-muted text-sm">{i18n.t("auth.or")}</div>

    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="btn" onclick={() => go("explore")}>
        <Icon icon="lucide:compass" class="size-4" />
        {i18n.t("rail.server.exploreChoice")}
      </button>
      <button type="button" class="btn" onclick={() => go("create")}>
        <Icon icon="lucide:plus" class="size-4" />
        {i18n.t("rail.server.createChoice")}
      </button>
    </div>
  {:else if step === "create"}
    <form class="flex flex-col gap-3" onsubmit={submitCreate}>
      {@render back()}
      <IconPicker bind:file={icon} {name} label={i18n.t("rail.server.iconPick")} disabled={busy !== null} />
      <input
        class="input w-full"
        autocomplete="off"
        aria-label={i18n.t("rail.server.name")}
        placeholder={i18n.t("rail.server.name")}
        readonly={busy !== null}
        bind:value={name}
        {@attach focus}
      />
      {#if error}
        <p class="text-error text-xs" role="alert">{i18n.text(error)}</p>
      {/if}
      <button type="submit" class="btn btn-primary" disabled={name.trim() === "" || busy !== null}>
        {#if busy === "create"}
          <span class="loading loading-spinner loading-sm"></span>
        {:else}
          {i18n.t("ui.create")}
        {/if}
      </button>
    </form>
  {:else}
    <div class="flex flex-col gap-3">
      {@render back()}
      <label class="input w-full">
        <Icon icon="lucide:search" class="size-4 shrink-0 text-muted" />
        <input
          type="search"
          aria-label={i18n.t("rail.server.exploreSearch")}
          placeholder={i18n.t("rail.server.exploreSearch")}
          bind:value={query}
          {@attach focus}
        />
      </label>

      {#if error}
        <p class="text-error text-xs" role="alert">{i18n.text(error)}</p>
      {/if}

      {#if spaces === null}
        <div class="flex justify-center py-10">
          <span class="loading loading-spinner text-muted"></span>
        </div>
      {:else if spaces.length === 0}
        <p class="py-10 text-center text-muted text-sm">{i18n.t("ui.noResults")}</p>
      {:else}
        <ul class="flex max-h-96 flex-col gap-1 overflow-y-auto">
          {#each spaces as space (space.id)}
            <li class="flex items-center gap-3 rounded-field px-2 py-2 hover:bg-base-content/5">
              <Avatar name={space.name} mxc={space.avatarUrl} size="sm" />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="flex min-w-0 items-center gap-2">
                  <span class="truncate font-semibold text-sm">{space.name}</span>
                  <span class="flex shrink-0 items-center gap-1 text-muted text-xs tabular-nums">
                    <Icon icon="lucide:users" class="size-3" />
                    {i18n.format.number(space.members)}
                  </span>
                </span>
                {#if space.topic}
                  <span class="truncate text-muted text-xs">{space.topic}</span>
                {/if}
              </span>
              <button
                type="button"
                class={["btn btn-sm shrink-0", space.joined ? "btn-ghost" : "btn-primary"]}
                disabled={busy !== null}
                onclick={() => enterSpace(space)}
              >
                {#if busy === space.id}
                  <span class="loading loading-spinner loading-xs"></span>
                {:else}
                  {i18n.t(space.joined ? "rail.server.open" : "rail.server.join")}
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</Dialog>

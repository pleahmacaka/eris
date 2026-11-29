<script lang="ts">
import Icon from "@iconify/svelte"
import { tooltip } from "#lib/attachments/tooltip.js"
import FormattedBody from "#lib/components/chat/FormattedBody.svelte"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import { type FormattedNode, plainText } from "#lib/matrix/formatted.js"
import { parseMatrixTo } from "#lib/matrix/mentions.js"
import { blocklistStore } from "#lib/store/blocklist.svelte.js"
import { chatStore } from "#lib/store/chat.svelte.js"
import { profileCardStore } from "#lib/store/profileCard.svelte.js"
import { goto } from "$app/navigation"

type Props = { href: string | null; children: FormattedNode[] }

const PILL = [
  "inline-flex cursor-pointer items-center gap-0.5 rounded-sm px-1 align-bottom font-medium",
  "bg-primary/20 text-primary hover:bg-primary/30",
]

const DENIED = [
  "inline-flex items-center gap-1 rounded-sm px-1 align-bottom font-medium",
  "bg-base-content/10 text-base-content/60",
]

let { href, children }: Props = $props()

const target = $derived(href ? parseMatrixTo(href) : null)
const userId = $derived(target?.kind === "user" ? target.userId : null)
const room = $derived(target?.kind === "room" ? target : null)
const linked = $derived(room ? chatStore.linkedRoom(room) : null)
const label = $derived(plainText(children))
const userName = $derived(
  chatStore.members.find(member => member.userId === userId)?.name ??
    (label.startsWith("@") ? label.slice(1) : label),
)
</script>

{#if userId}
  <button
    type="button"
    class={PILL}
    {@attach tooltip(userId)}
    onclick={event => profileCardStore.open(userId, event.currentTarget)}
  >
    @{userName}
  </button>
{:else if room && linked}
  <button
    type="button"
    class={PILL}
    aria-label={room.eventId ? i18n.t("chat.link.message", { name: linked.name }) : undefined}
    onclick={() => goto(linked.path)}
  >
    <Icon icon="lucide:hash" class="size-3.5 shrink-0" />
    {linked.name}
    {#if room.eventId}
      <Icon icon="lucide:chevron-right" class="size-3.5 shrink-0 opacity-70 rtl:-scale-x-100" />
      <Icon icon="lucide:message-square" class="size-3.5 shrink-0" />
    {/if}
  </button>
{:else if room}
  <span class={DENIED} {@attach tooltip(href)}>
    <Icon icon="lucide:lock" class="size-3.5 shrink-0" />
    {i18n.t("chat.link.noAccess")}
  </span>
{:else if href && blocklistStore.blocksUrl(href)}
  <span class={DENIED}>
    <Icon icon="lucide:ban" class="size-3.5 shrink-0" />
    {i18n.t("chat.link.blocked")}
  </span>
{:else if href}
  <a {href} target="_blank" rel="noreferrer noopener" class="link link-primary">
    <FormattedBody nodes={children} />
  </a>
{:else}
  <FormattedBody nodes={children} />
{/if}

<script lang="ts">
import { hostList } from "@atrix/host/p2p/hosts.svelte.ts"
import { conversations, type Row, type Status } from "@atrix/host/store/conversations.svelte.ts"
import { startDrag } from "@atrix/host/store/drag.ts"
import { keyOf } from "@atrix/host/store/keys.ts"
import { openConversation } from "@atrix/host/store/nav.svelte.ts"
import { panes } from "@atrix/host/store/panes.svelte.ts"
import { titles } from "@atrix/host/store/recent.ts"
import { m } from "@atrix/i18n/messages.js"
import { contextMenu } from "@atrix/ui/contextMenu.svelte.ts"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import IconButton from "@atrix/ui/IconButton.svelte"
import { tooltip } from "@atrix/ui/tooltip.ts"
import Icon from "@iconify/svelte"
import { conversationMenu, pinItem } from "./conversationMenu.ts"
import { elapsed } from "./format.ts"

let { rail = false }: { rail?: boolean } = $props()

const lists = $derived(conversations())

const many = $derived(hostList().length > 1)

let frozen = $state.raw<Map<string, number> | null>(null)

let renaming = $state<{ key: string; value: string } | null>(null)

const commitRename = () => {
  const current = renaming

  renaming = null

  if (!current) {
    return
  }

  titles.set(current.key, current.value.trim())
}

const startRename = (row: Row) => {
  renaming = { key: row.item.key, value: row.item.title }
}

const recent = $derived.by(() => {
  const at = frozen

  if (!at) {
    return lists.recent
  }

  const rank = (row: Row) => at.get(row.item.key) ?? Number.MAX_SAFE_INTEGER

  return lists.recent.toSorted((a, b) => rank(a) - rank(b))
})

const freeze = () => {
  frozen = new Map(recent.map((r, i) => [r.item.key, i]))
}

const activeKey = $derived(panes.active.current ? keyOf(panes.active.current) : null)

const openKeys = $derived(
  new Set(panes.leaves.flatMap(l => (l.current ? [keyOf(l.current)] : []))),
)

const clustered = $derived(panes.leaves.length > 1 ? openKeys : new Set<string>())

$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 30_000)

  return () => clearInterval(timer)
})

let now = $state(Date.now())

const empty = $derived(lists.pinned.length === 0 && recent.length === 0)

const STATUS_LABEL: Record<Status, () => string> = {
  waiting: m.status_waiting,
  running: m.status_running,
  done: m.status_done,
  idle: m.status_idle,
}

const STATUS_TONE: Record<Status, string> = {
  waiting: "text-warning",
  running: "text-primary animate-breathe",
  done: "text-primary",
  idle: "opacity-60",
}
</script>

{#snippet heading(label: string)}
  <h3 class="flex h-8 items-center ps-4 pe-2 text-xs font-medium text-base-content/60">
    <span class="min-w-0 truncate">{label}</span>
  </h3>
{/snippet}

{#snippet entry(row: Row)}
  {@const active = activeKey === row.item.key}
  {@const device = many ? row.item.device : null}
  {@const pin = pinItem(row)}
  <li class="group min-w-0">
    <div class="relative">
      <button
        type="button"
        class={[
          "flex w-full min-w-0 cursor-grab flex-col gap-0.5 rounded-field px-2 py-1.5 text-start outline-none",
          "transition-colors duration-140 active:cursor-grabbing",
          active
            ? "bg-primary/8"
            : clustered.has(row.item.key)
              ? "bg-base-content/5"
              : "hover:bg-base-content/5 focus-visible:bg-base-content/5",
        ]}
        draggable="true"
        ondragstart={e => startDrag(e, row.item.current)}
        onclick={() => openConversation(row.item.current)}
        oncontextmenu={e => contextMenu.show(e, conversationMenu(row, () => startRename(row)))}
      >
        {#if device}
          <span class="min-w-0 truncate ps-6 text-xs text-base-content/60">{device}</span>
        {/if}
        <span class="flex min-w-0 items-center gap-2 text-sm">
          <Icon
            icon={row.item.icon}
            class={["size-4 shrink-0", STATUS_TONE[row.status]]}
            role="img"
            aria-label={STATUS_LABEL[row.status]()}
          />
          {#if renaming && renaming.key === row.item.key}
            <input
              class="input input-xs min-w-0 flex-1"
              aria-label={m.menu_rename()}
              bind:value={renaming.value}
              onkeydown={e => {
                if (e.key === "Enter") {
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
            <span
              class={[
                "min-w-0 flex-1 truncate",
                row.status === "done" && "font-semibold",
                active && "text-primary",
              ]}
            >
              {row.item.title}
            </span>
          {/if}
          <span
            class="flex shrink-0 items-center gap-1.5 text-xs text-base-content/50 group-hover:invisible group-focus-within:invisible"
          >
            {#if openKeys.has(row.item.key) && !active}
              <Icon icon="lucide:panel-right" class="size-3 shrink-0" aria-label={m.chat_open_elsewhere()} />
            {/if}
            {#if row.since}
              <span class={["tabular-nums", row.status !== "idle" && "text-primary"]}>
                {elapsed(row.since, now)}
              </span>
            {/if}
          </span>
        </span>
      </button>
      <IconButton
        icon={pin.icon ?? "lucide:pin"}
        label={pin.label}
        size="xs"
        class="invisible absolute end-1 bottom-0.5 group-hover:visible group-focus-within:visible"
        onclick={pin.run}
      />
    </div>
    {#if row.subagents.length > 0 && row.item.current.kind === "session"}
      {@const session = row.item.current}
      <div class="flex w-full min-w-0 items-center gap-1 ps-3 pe-2">
        <span class="mb-2.5 h-3 w-2 shrink-0 self-end rounded-es-md border-s border-b border-base-content/25"></span>
        <div class="flex min-w-0 -space-x-2 overflow-hidden">
          {#each row.subagents as sub (sub.id)}
            {@const target = {
              kind: "session" as const,
              host: session.host,
              id: row.id,
              agent: { id: sub.id, description: sub.description },
            }}
            <button
              type="button"
              class={[
                "relative grid size-6 cursor-pointer place-items-center rounded-full border-2 border-base-200",
                "transition-colors duration-140 hover:z-10 hover:bg-base-content/25",
                activeKey === keyOf(target) ? "bg-primary text-primary-content" : "bg-base-300 text-base-content/80",
              ]}
              aria-label={sub.description}
              {@attach tooltip(() => [sub.description], () => true)}
              onclick={() => openConversation(target)}
            >
              <Icon icon={row.item.icon} class="size-3.5 animate-breathe" />
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </li>
{/snippet}

{#snippet railEntry(row: Row)}
  <li>
    <button
      type="button"
      class={["size-8 content-center justify-center p-0", activeKey === row.item.key && "menu-active"]}
      aria-label={row.item.title}
      {@attach tooltip(() => [row.item.title, row.item.source, STATUS_LABEL[row.status]()], () => true)}
      draggable="true"
      ondragstart={e => startDrag(e, row.item.current)}
      onclick={() => openConversation(row.item.current)}
      oncontextmenu={e => contextMenu.show(e, conversationMenu(row))}
    >
      <Icon
        icon={row.item.icon}
        class={["size-4 shrink-0", STATUS_TONE[row.status]]}
      />
    </button>
  </li>
{/snippet}

{#if rail}
  <ul class="menu w-full items-center gap-0.5 px-1 pt-0">
    {#each lists.pinned as row (row.item.key)}
      {@render railEntry(row)}
    {/each}
    {#each recent as row (row.item.key)}
      {@render railEntry(row)}
    {/each}
  </ul>
{:else}
  <div
    class="flex flex-col pb-2"
    role="presentation"
    onpointerenter={freeze}
    onpointerleave={() => (frozen = null)}
  >
    {#if empty}
      <EmptyState icon="lucide:inbox" text={m.chat_none()} class="py-6" />
    {/if}
    {#if lists.pinned.length > 0}
      {@render heading(m.sessions_pinned())}
      <ul class="flex flex-col gap-0.5 px-2">
        {#each lists.pinned as row (row.item.key)}
          {@render entry(row)}
        {/each}
      </ul>
    {/if}
    {#if recent.length > 0}
      {@render heading(m.sessions_recent())}
      <ul class="flex flex-col gap-0.5 px-2">
        {#each recent as row (row.item.key)}
          {@render entry(row)}
        {/each}
      </ul>
    {/if}
  </div>
{/if}

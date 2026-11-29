<script lang="ts">
import UpcomingList from "@atrix/calendar/UpcomingList.svelte"
import { hostById, hostList, LOCAL } from "@atrix/host/p2p/hosts.svelte.ts"
import { nav } from "@atrix/host/store/nav.svelte.ts"
import { CALENDAR_PAGE, PAGES } from "@atrix/host/store/pages.ts"
import { m } from "@atrix/i18n/messages.js"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import DatasourceList from "#lib/datasource/DatasourceList.svelte"
import AgentList from "#lib/harness/AgentList.svelte"
import KnowledgeTree from "#lib/knowledge/KnowledgeTree.svelte"
import ConversationList from "#lib/workspace/ConversationList.svelte"

let { rail = false }: { rail?: boolean } = $props()

const page = $derived(
  (nav.page !== "apps" &&
    [...PAGES, CALENDAR_PAGE].find(p => p.id === nav.page)) ||
    PAGES.find(p => p.id === "chat") ||
    PAGES[0],
)

const local = $derived(hostById(LOCAL))

const hosts = $derived(hostList().map(h => h.view))

let above = $state(false)

let below = $state(false)

const edges = (node: HTMLElement) => {
  const measure = () => {
    above = node.scrollTop > 0
    below = node.scrollTop + node.clientHeight < node.scrollHeight - 1
  }
  const observer = new ResizeObserver(measure)

  measure()
  node.addEventListener("scroll", measure, { passive: true })
  observer.observe(node)

  for (const child of node.children) {
    observer.observe(child)
  }

  return () => {
    node.removeEventListener("scroll", measure)
    observer.disconnect()
  }
}
</script>

{#if rail}
  <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto scrollbar-none">
    {#if page.id === "chat"}
      <ConversationList rail />
    {/if}
  </div>
{:else}
  <div
    class={[
      "min-h-0 flex-1 overflow-x-hidden overflow-y-auto",
      above && "mask-t-from-94%",
      below && "mask-b-from-94%",
    ]}
    {@attach edges}
  >
    {#if page.id === "chat"}
      <ConversationList />
    {:else if page.id === "agent"}
      <AgentList />
    {:else if page.id === "knowledge"}
      <KnowledgeTree />
    {:else if page.id === "calendar" && hosts.length > 0}
      <UpcomingList {hosts} />
    {:else if page.id === "data"}
      {#if local}
        <DatasourceList host={local} bind:selected={nav.table} />
      {:else}
        <EmptyState
          icon="lucide:monitor-off"
          title={m.local_host_none_title()}
          text={m.local_host_none_text()}
        />
      {/if}
    {/if}
  </div>
{/if}

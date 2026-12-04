<script lang="ts">
import CalendarView from "@atrix/calendar/CalendarView.svelte"
import { nav } from "@atrix/host/store/nav.svelte.ts"
import { panes } from "@atrix/host/store/panes.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import EmptyState from "@atrix/ui/EmptyState.svelte"
import type { Snippet } from "svelte"
import AppsHome from "#lib/apps/AppsHome.svelte"
import TableView from "#lib/datasource/TableView.svelte"
import AgentEditor from "#lib/harness/AgentEditor.svelte"
import PromptEditor from "#lib/harness/PromptEditor.svelte"
import KnowledgeView from "#lib/knowledge/KnowledgeView.svelte"
import FindBar from "./FindBar.svelte"
import { hostViews, localHost } from "./hostQueries.ts"
import PaneNode from "./PaneNode.svelte"
import TitleBar from "./TitleBar.svelte"

let { files }: { files?: Snippet } = $props()

const local = $derived(localHost())

const hosts = $derived(hostViews())

const sharedInput = $derived(panes.shared && panes.leaves.length > 1)
</script>

{#snippet noHost()}
  <EmptyState
    icon="lucide:monitor-off"
    title={m.local_host_none_title()}
    text={m.local_host_none_text()}
    centered
  />
{/snippet}

<section
  class="island @container relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
  aria-label={m.shell_workspace()}
>
  <FindBar />
  <TitleBar />
  {#if nav.page === "chat"}
    <div
      class="flex min-h-0 min-w-0 flex-1"
      bind:clientWidth={panes.width}
      bind:clientHeight={panes.height}
    >
      <PaneNode node={panes.root} />
    </div>
    {#if sharedInput}
      <div class="shrink-0 pt-1" bind:this={panes.inputSlot}></div>
    {/if}
  {:else if nav.page === "agent"}
    {#if nav.agent?.startsWith("prompt:")}
      <PromptEditor />
    {:else if nav.agent}
      <AgentEditor />
    {:else}
      <EmptyState
        centered
        icon="lucide:contact-round"
        title={m.agents_pick_title()}
        text={m.agents_pick_text()}
      />
    {/if}
  {:else if nav.page === "knowledge"}
    <KnowledgeView />
  {:else if nav.page === "apps"}
    <AppsHome />
  {:else if nav.page === "files"}
    {@render files?.()}
  {:else if nav.page === "calendar"}
    {#if hosts.length > 0}
      <svelte:boundary>
        <CalendarView {hosts} />

        {#snippet failed(_error, reset)}
          <EmptyState icon="lucide:calendar-x" text={m.calendar_failed()} centered>
            <button type="button" class="btn btn-sm" onclick={reset}>{m.calendar_reload()}</button>
          </EmptyState>
        {/snippet}
      </svelte:boundary>
    {:else}
      {@render noHost()}
    {/if}
  {:else}
    {#if !local}
      {@render noHost()}
    {:else if nav.table}
      {#key `${nav.table.name}/${nav.table.table}`}
        <TableView host={local} name={nav.table.name} table={nav.table.table} />
      {/key}
    {:else}
      <EmptyState
        icon="lucide:database"
        title={m.ds_select_table_title()}
        text={m.ds_select_table()}
        centered
      />
    {/if}
  {/if}
</section>

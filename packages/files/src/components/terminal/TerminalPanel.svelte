<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import {
    acceptTabs,
    adoptTab,
    defaultShell,
    PaneArea,
    popOut,
    session,
    sessionShortcut,
    setHost,
    TabStrip,
  } from "@atrix/terminal/index.ts"
  import Icon from "@iconify/svelte"
  import { type Explorer, fail } from "../../store/explorer.svelte"
  import { terminal, terminalPrefs } from "../../store/terminal.svelte"
  import Splitter from "../kit/Splitter.svelte"

  let { explorer }: { explorer: Explorer } = $props()

  const side = $derived(
    (terminal.position ?? terminalPrefs.position) === "side",
  )

  setHost({
    shell: () => defaultShell(terminalPrefs.shell),
    cwd: () => (explorer.filesystem ? explorer.tab.location : null),
    empty: () => (terminal.open = false),
  })

  $effect(() =>
    acceptTabs(handoff => {
      terminal.open = true
      adoptTab(handoff)
    }),
  )

  const onkeydowncapture = (e: KeyboardEvent) => {
    if (sessionShortcut(e)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const resizeWidth = {
    axis: "x",
    invert: true,
    min: 16,
    max: 60,
    get: () => terminalPrefs.width,
    set: (width: number) => (terminalPrefs.width = width),
  } as const

  const resizeHeight = {
    axis: "y",
    invert: true,
    min: 6,
    max: 40,
    get: () => terminalPrefs.height,
    set: (height: number) => (terminalPrefs.height = height),
  } as const
</script>

{#if session.tabs.length > 0}
  <section
    aria-label={m.files_terminal_title()}
    class={[
      "flex shrink-0 bg-base-100",
      side ? "flex-row" : "flex-col",
      !terminal.open && "hidden",
    ]}
    style:height={side ? undefined : `${terminalPrefs.height}rem`}
    style:width={side ? `${terminalPrefs.width}rem` : undefined}
    {onkeydowncapture}
  >
    <Splitter
      resize={side ? resizeWidth : resizeHeight}
      label={m.files_terminal_resize()}
    />

    <div class="flex min-h-0 min-w-0 grow flex-col">
      <header
        class="flex h-9 shrink-0 items-stretch bg-base-300/60 select-none"
      >
        <TabStrip />

        <div class="grow"></div>

        <button
          type="button"
          class="btn btn-ghost h-full rounded-none border-0 px-3"
          aria-label={side
            ? m.files_terminal_to_bottom()
            : m.files_terminal_to_side()}
          title={side ? m.files_terminal_to_bottom() : m.files_terminal_to_side()}
          onclick={() => (terminal.position = side ? "bottom" : "side")}
        >
          <Icon
            icon={side ? "lucide:panel-bottom" : "lucide:panel-right"}
            class="size-4"
          />
        </button>

        <button
          type="button"
          class="btn btn-ghost h-full rounded-none border-0 px-3"
          aria-label={m.files_terminal_pop_out()}
          title={m.files_terminal_pop_out()}
          onclick={() => popOut().catch(fail)}
        >
          <Icon icon="lucide:square-arrow-out-up-right" class="size-4" />
        </button>

        <button
          type="button"
          class="btn btn-ghost h-full rounded-none border-0 px-3"
          aria-label={m.files_terminal_close()}
          title={m.files_terminal_close()}
          onclick={() => (terminal.open = false)}
        >
          <Icon icon="lucide:x" class="size-4" />
        </button>
      </header>

      <PaneArea visible={terminal.open} />
    </div>
  </section>
{/if}

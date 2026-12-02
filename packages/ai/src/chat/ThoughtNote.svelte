<script lang="ts">
import { plainText } from "@atrix/host/chat/plain.ts"
import { m } from "@atrix/i18n/messages.js"
import Markdown from "@atrix/ui/Markdown.svelte"
import Icon from "@iconify/svelte"

const WINDOW = 10

let { text, live = false }: { text: string; live?: boolean } = $props()

let expanded = $state(false)

// reasoning that just finished settles into the folded state
$effect(() => {
  if (!live) {
    expanded = false
  }
})

const lines = $derived(plainText(text).split("\n"))

const open = $derived(live || expanded)

const preview = $derived(
  live ? lines.slice(-WINDOW) : lines.slice(0, WINDOW),
)

const shown = $derived(expanded ? text : preview.join("\n"))
</script>

{#if text.trim()}
  <section
    class="flex min-w-0 flex-col gap-1 border-l-2 border-base-content/10 ps-3 text-base-content/55"
    aria-label={m.chat_reasoning()}
  >
    <button
      type="button"
      class="flex w-full cursor-pointer items-center gap-1.5 self-start text-xs"
      aria-expanded={open}
      aria-label={m.chat_reasoning()}
      onclick={() => {
        expanded = !expanded
      }}
    >
      <Icon icon="lucide:brain" class="size-3.5 shrink-0" />
      <span class={["shrink-0", live && "shimmer"]}>{m.chat_reasoning()}</span>
      <Icon
        icon="lucide:chevron-down"
        class={[
          "size-3 shrink-0 opacity-50 transition-transform duration-140",
          open && "rotate-180",
        ]}
      />
    </button>
    <div
      class="grid transition-[grid-template-rows] duration-200 ease-out"
      style:grid-template-rows={open ? "1fr" : "0fr"}
    >
      <div class="min-h-0 overflow-hidden text-sm">
        {#if expanded}
          <Markdown {text} />
        {:else}
          <div class="markdown whitespace-pre-wrap">{shown}</div>
        {/if}
      </div>
    </div>
  </section>
{/if}

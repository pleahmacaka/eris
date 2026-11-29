<script lang="ts">
import FormattedBody from "#lib/components/chat/FormattedBody.svelte"
import MessageAttachment from "#lib/components/chat/MessageAttachment.svelte"
import { linkify, parseFormattedBody } from "#lib/matrix/formatted.js"
import type { ChatMessage } from "#lib/matrix/timeline.js"

let { item }: { item: ChatMessage } = $props()

const source = $derived(item.formattedBody)
const nodes = $derived(
  linkify(
    source === null
      ? [{ type: "text", text: item.body }]
      : parseFormattedBody(source),
  ),
)
</script>

{#if item.attachment}
  <MessageAttachment attachment={item.attachment} />
{:else}
  <div class={["select-text break-words text-md", source === null && "whitespace-pre-wrap"]}>
    <FormattedBody {nodes} />
  </div>
{/if}

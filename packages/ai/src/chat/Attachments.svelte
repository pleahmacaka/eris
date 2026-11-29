<script lang="ts">
import { native } from "@atrix/core/native.ts"
import type { FileRef } from "@atrix/host/acp/items.ts"
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import Thumbnail from "./Thumbnail.svelte"

let { files, mine = false }: { files: FileRef[]; mine?: boolean } = $props()

let loaded = $state<Record<string, string>>({})

$effect(() => {
  for (const file of files) {
    const path = file.path

    if (path && !file.url && !loaded[path]) {
      native<ArrayBuffer>("read_image", { path })
        .then(bytes => {
          loaded[path] = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }))
        })
        .catch(() => {})
    }
  }
})

const resolved = $derived(
  files.map(f => (f.path && !f.url && loaded[f.path] ? { ...f, url: loaded[f.path] } : f)),
)

const images = $derived(
  resolved.filter(f => f.mimeType.startsWith("image/") && f.url),
)

const others = $derived(resolved.filter(f => !images.includes(f)))

const chip = "island flex h-16 max-w-64 min-w-0 items-center gap-2 px-3 text-sm"
</script>

{#snippet label(file: FileRef)}
  <Icon
    icon={file.mimeType.startsWith("image/") ? "lucide:image" : "lucide:file-text"}
    class="size-5 shrink-0 opacity-70"
  />
  <span class="min-w-0 truncate">{file.name}</span>
{/snippet}

<div class={["flex max-w-xl min-w-0 flex-col gap-2", mine && "items-end self-end"]}>
  {#if images.length > 0}
    <ul
      class={["flex flex-wrap gap-2", mine && "justify-end"]}
      aria-label={m.attach_images()}
    >
      {#each images as file, index (index)}
        <li class="max-w-full">
          <Thumbnail url={file.url ?? ""} name={file.name} />
        </li>
      {/each}
    </ul>
  {/if}
  {#if others.length > 0}
    <ul
      class={["flex max-w-full flex-wrap gap-2", mine && "justify-end"]}
      aria-label={m.attach_files()}
    >
      {#each others as file, index (index)}
        <li class="min-w-0">
          {#if file.url}
            <a
              href={file.url}
              download={file.name}
              class={[chip, "cursor-pointer hover:bg-inset"]}
              title={m.attach_download({ name: file.name })}
            >
              {@render label(file)}
            </a>
          {:else}
            <span class={chip} title={file.name}>
              {@render label(file)}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>


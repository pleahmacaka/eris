<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import Icon from "@iconify/svelte"
import WindowControls from "#lib/components/kit/WindowControls.svelte"
import { baseName } from "./locations"
import { assetUrl, modelFiles, takeIntent } from "./native"

type Model = { name: string; objUrl: string; mtlUrl?: string }

let model = $state<Model | null>(null)

let failed = $state(false)

takeIntent()
  .then(intent => {
    if (!intent.path) {
      throw new Error("missing")
    }

    return modelFiles(intent.path)
  })
  .then(files => {
    model = {
      name: baseName(files.obj),
      objUrl: assetUrl(files.obj),
      mtlUrl: files.mtl ? assetUrl(files.mtl) : undefined,
    }
  })
  .catch(() => (failed = true))
</script>

<div class="flex h-full min-h-0 flex-col">
  <header
    data-tauri-drag-region
    class="flex h-10 shrink-0 items-center gap-2 pl-3 select-none"
  >
    <Icon icon="lucide:box" class="size-4 text-base-content/60" />

    <span class="truncate text-sm">
      {model?.name ?? m.files_viewer_title()}
    </span>

    <div data-tauri-drag-region class="h-full grow"></div>

    <WindowControls />
  </header>

  <main class="relative min-h-0 grow bg-base-100/70">
    {#if model}
      {#await import("@atrix/viewer/index.ts") then { ModelViewer }}
        <ModelViewer
          objUrl={model.objUrl}
          mtlUrl={model.mtlUrl}
          title={model.name}
        />
      {/await}
    {:else}
      <div
        class={[
          "flex size-full flex-col items-center justify-center gap-2 text-sm",
          "text-base-content/50",
        ]}
      >
        {#if failed}
          <Icon icon="lucide:circle-alert" class="size-6" />
          {m.files_states_missing()}
        {:else}
          <span class="loading loading-spinner loading-md text-primary"></span>
          {m.files_viewer_loading()}
        {/if}
      </div>
    {/if}
  </main>
</div>

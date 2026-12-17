<script lang="ts">
  import BrowseAsks from "./BrowseAsks.svelte"
  import { share, startShare } from "./share.svelte"

  $effect(() => startShare())
</script>

{#if share.state.browseAsks.length > 0}
  <div
    class={[
      "fixed right-4 bottom-12 z-50 flex w-80 flex-col gap-2",
      "rounded-box bg-base-100 shadow-lg",
    ]}
  >
    <BrowseAsks />
  </div>
{/if}

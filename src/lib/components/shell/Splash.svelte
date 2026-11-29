<script lang="ts">
import { logoPainter } from "#lib/brand/ascii/sources.js"
import AsciiArt from "#lib/components/brand/AsciiArt.svelte"
import { i18n } from "#lib/i18n/i18n.svelte.js"

let { overlay = false }: { overlay?: boolean } = $props()
</script>

<div
  class={[
    "flex h-full items-center justify-center",
    overlay ? "bg-base-100/50 backdrop-blur-md" : "backglow",
  ]}
  role="status"
  aria-live="polite"
>
  <div class="flex flex-col items-center gap-3">
    <AsciiArt paint={logoPainter} cols={64} rows={34} wave class="w-40" />
    {#if i18n.ready}
      <p class="text-muted text-sm">{i18n.t("shell.splash.connecting")}</p>
    {/if}
  </div>
</div>

<script lang="ts">
import type { Copy } from "#lib/server/copy.js"
import DownloadOptions from "./DownloadOptions.svelte"
import Section from "./Section.svelte"

let { t }: { t: Copy } = $props()
</script>

<Section id="download" title={t.download.title} body={t.download.body}>
  <DownloadOptions {t} />
</Section>

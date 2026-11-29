<script lang="ts">
  import { m } from "@atrix/i18n/messages.js"
  import Section from "#lib/components/kit/Section.svelte"
  import Devices from "./Devices.svelte"
</script>

<Section title={m.files_devices_title()}>
  <div class="px-4 py-3">
    <Devices />
  </div>
</Section>

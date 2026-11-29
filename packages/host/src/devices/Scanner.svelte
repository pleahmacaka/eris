<script lang="ts">
import { m } from "@atrix/i18n/messages.js"
import { errorText } from "@atrix/ui/attempt.svelte.ts"
import { onMount } from "svelte"

let {
  onscan,
  onfail,
}: { onscan: (code: string) => void; onfail: (reason: string) => void } =
  $props()

const scanNative = async () => {
  const { Format, requestPermissions, scan } = await import(
    "@tauri-apps/plugin-barcode-scanner"
  )

  if ((await requestPermissions()) !== "granted") {
    throw new Error(m.pair_camera())
  }

  const { content } = await scan({ formats: [Format.QRCode] })

  onscan(content)
}

onMount(() => {
  scanNative().catch((e: unknown) => onfail(errorText(e)))
})
</script>

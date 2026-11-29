<script lang="ts">
import Toasts from "@atrix/files/components/window/Toasts.svelte"
import type { Snippet } from "svelte"

let { children }: { children: Snippet } = $props()
</script>

{@render children()}

<Toasts />

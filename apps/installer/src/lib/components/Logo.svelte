<script lang="ts">
import type { ClassValue } from "svelte/elements"

let { class: extra }: { class?: ClassValue } = $props()
</script>

<svg class={extra} viewBox="0 0 48 48" aria-hidden="true">
  <path d="M24 4 L5 44 L22 44 A64.18 64.18 0 0 0 24 4 Z" fill="#9E6ADD" />
  <path d="M28.96 14.45 L43 44 L25.2 44 A67.18 67.18 0 0 0 28.96 14.45 Z" fill="#BAA3DB" />
</svg>

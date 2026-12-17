<script lang="ts">
import type { ClassValue } from "svelte/elements"

let { class: extra }: { class?: ClassValue } = $props()
</script>

<svg class={extra} viewBox="0 0 48 48" aria-hidden="true">
  <path d="M6.780 24.000 L22.453 4.886 A20.500 25.000 0 0 1 22.453 43.114 Z" fill="#9E6ADD" />
  <path d="M29.365 9.543 L41.220 24.000 L29.365 38.457 A23.500 28.000 0 0 0 29.365 9.543 Z" fill="#BAA3DB" />
</svg>

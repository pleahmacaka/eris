<script lang="ts">
let { label }: { label: string } = $props()
</script>

<a
  class={[
    "btn btn-primary btn-sm sr-only",
    "focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50",
  ]}
  href="#content"
>
  {label}
</a>

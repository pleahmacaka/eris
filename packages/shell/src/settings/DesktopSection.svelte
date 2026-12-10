<script lang="ts">
import type { DesktopSection } from "@eris/core/components.ts"
import Section from "@eris/ui/Section.svelte"
import type { Snippet } from "svelte"

let {
  id,
  title,
  actions,
  children,
}: {
  id?: DesktopSection
  title?: string
  actions?: Snippet
  children: Snippet
} = $props()
</script>

<div data-desktop-section={id}>
  <Section {title} {actions}>
    {@render children()}
  </Section>
</div>

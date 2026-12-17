<script lang="ts">
  import { m } from "@eris/i18n/messages.js"
  import Section from "@eris/ui/Section.svelte"
  import { entryIcon, entryLabel, LOCKED_ITEMS } from "../../store/menu-entries"
  import { type MenuSection, prefs } from "../../store/prefs.svelte"
  import { verbIcon } from "../../store/shell-verbs"
  import OrderList from "./OrderList.svelte"

  const SECTION_ICONS: Record<MenuSection, string> = {
    open: "lucide:square-arrow-out-up-right",
    shell: "lucide:puzzle",
    archive: "lucide:file-archive",
    edit: "lucide:scissors",
    organize: "lucide:pin",
    properties: "lucide:info",
  }

  const SECTION_LABELS: Record<MenuSection, () => string> = {
    open: m.files_settings_context_menu_sections_open,
    shell: m.files_settings_context_menu_sections_shell,
    archive: m.files_settings_context_menu_sections_archive,
    edit: m.files_settings_context_menu_sections_edit,
    organize: m.files_settings_context_menu_sections_organize,
    properties: m.files_settings_context_menu_sections_properties,
  }

  const SECTION_HINTS: Record<MenuSection, () => string> = {
    open: m.files_settings_context_menu_hints_open,
    shell: m.files_settings_context_menu_hints_shell,
    archive: m.files_settings_context_menu_hints_archive,
    edit: m.files_settings_context_menu_hints_edit,
    organize: m.files_settings_context_menu_hints_organize,
    properties: m.files_settings_context_menu_hints_properties,
  }

  const verbs = $derived(
    new Map(prefs.shellVerbs.map(verb => [verb.id, verb])),
  )

  const labelOf = (id: string) => verbs.get(id)?.label ?? entryLabel(id)

  const iconOf = (id: string) => {
    const verb = verbs.get(id)

    return verb ? verbIcon(verb.icon) : entryIcon(id)
  }

  const locked = (id: string) => LOCKED_ITEMS.includes(id)
</script>

<Section
  title={m.files_settings_context_menu_title()}
  description={m.files_settings_order_hint()}
>
  <OrderList
    bind:arrangement={prefs.menuLayout}
    label={m.files_settings_context_menu_title()}
    labelOf={id => SECTION_LABELS[id]()}
    hintOf={id => SECTION_HINTS[id]()}
    iconOf={id => SECTION_ICONS[id]}
    locked={id => id === "properties"}
  />
</Section>

{#each prefs.menuLayout.order as section (section)}
  {@const title = SECTION_LABELS[section]()}

  <Section
    {title}
    description={section === "shell" && prefs.shellVerbs.length === 0
      ? m.files_settings_context_menu_shell_empty()
      : undefined}
  >
    {#if prefs.menuItems[section].order.length > 0}
      <OrderList
        bind:arrangement={prefs.menuItems[section]}
        label={title}
        {labelOf}
        {iconOf}
        {locked}
      />
    {/if}
  </Section>
{/each}

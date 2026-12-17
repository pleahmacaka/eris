<script lang="ts">
  import { m } from "@eris/i18n/messages.js"
  import Section from "@eris/ui/Section.svelte"
  import { SECTION_LABELS } from "../../labels"
  import { prefs } from "../../store/prefs.svelte"
  import {
    SIDEBAR_SECTIONS,
    sectionShown,
    showPath,
    sidebarLabel,
    toggleSection,
  } from "../../store/sidebar"
  import Row from "../kit/Row.svelte"
</script>

<Section title={m.files_sidebar_title()}>
  {#each SIDEBAR_SECTIONS as id (id)}
    <Row label={SECTION_LABELS[id]()} tip={m.files_sidebar_section_tip()}>
      <input
        type="checkbox"
        class="toggle toggle-sm toggle-primary"
        aria-label={SECTION_LABELS[id]()}
        checked={sectionShown(id)}
        onchange={() => toggleSection(id)}
      />
    </Row>
  {/each}

  {#each prefs.sidebar.hiddenPaths as path (path)}
    <Row label={sidebarLabel(path)} tip={m.files_sidebar_hidden_tip()}>
      <button
        type="button"
        class="btn btn-soft btn-sm"
        onclick={() => showPath(path)}
      >
        {m.files_sidebar_show()}
      </button>
    </Row>
  {/each}
</Section>

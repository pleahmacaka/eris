<script lang="ts">
  import { m } from "@eris/i18n/messages.js"
  import Section from "@eris/ui/Section.svelte"
  import type { GitHead } from "../../native"
  import { CLEANUP_HOURS, enableCleanup } from "../../store/cleanup.svelte"
  import {
    type CleanupColor,
    prefs,
    type RepoPart,
  } from "../../store/prefs.svelte"
  import CleanupBadge from "../items/CleanupBadge.svelte"
  import { CLEANUP_COLORS } from "../items/decor"
  import RepoChip from "../items/RepoChip.svelte"
  import Row from "../kit/Row.svelte"
  import Segmented from "../kit/Segmented.svelte"
  import GitHostSettings from "./GitHostSettings.svelte"
  import OrderList from "./OrderList.svelte"

  type Toggle = "duplicates" | "gitColors" | "emptyFolders"

  const TOGGLES: Record<Toggle, { label: () => string; hint: () => string }> =
    {
      duplicates: {
        label: m.files_settings_decor_duplicates,
        hint: m.files_settings_decor_duplicates_hint,
      },
      gitColors: {
        label: m.files_settings_decor_git_colors,
        hint: m.files_settings_decor_git_colors_hint,
      },
      emptyFolders: {
        label: m.files_settings_decor_empty_folders,
        hint: m.files_settings_decor_empty_folders_hint,
      },
    }

  const SAMPLE: GitHead = {
    branch: "main",
    remotes: [
      { name: "origin", url: "https://github.com/octocat/hello-world" },
      { name: "upstream", url: "https://github.com/github/hello-world" },
    ],
  }

  const PART_ICONS: Record<RepoPart, string> = {
    logo: "simple-icons:github",
    host: "lucide:globe",
    repo: "lucide:book-marked",
    branch: "lucide:git-branch",
    fork: "lucide:git-fork",
  }

  const PART_LABELS: Record<RepoPart, () => string> = {
    logo: m.files_settings_repo_chip_parts_logo,
    host: m.files_settings_repo_chip_parts_host,
    repo: m.files_settings_repo_chip_parts_repo,
    branch: m.files_settings_repo_chip_parts_branch,
    fork: m.files_settings_repo_chip_parts_fork,
  }

  const COLOR_LABELS: Record<CleanupColor, () => string> = {
    orange: m.files_settings_cleanup_colors_orange,
    amber: m.files_settings_cleanup_colors_amber,
    red: m.files_settings_cleanup_colors_red,
    primary: m.files_settings_cleanup_colors_primary,
  }
</script>

{#snippet switchRow(key: Toggle)}
  <Row label={TOGGLES[key].label()} tip={TOGGLES[key].hint()}>
    <input
      type="checkbox"
      class="toggle toggle-primary"
      aria-label={TOGGLES[key].label()}
      bind:checked={prefs[key]}
    />
  </Row>
{/snippet}

<Section title={m.files_settings_decor_title()}>
  {@render switchRow("duplicates")}
  {@render switchRow("gitColors")}
  {@render switchRow("emptyFolders")}
</Section>

<Section title={m.files_settings_repo_chip_title()}>
  <Row
    label={m.files_settings_repo_chip_title()}
    tip={m.files_settings_order_hint()}
  >
    <span class="flex" inert>
      <RepoChip kind="repo" head={SAMPLE} />
    </span>
  </Row>

  <OrderList
    bind:arrangement={prefs.repoChip}
    label={m.files_settings_repo_chip_title()}
    labelOf={id => PART_LABELS[id]()}
    iconOf={id => PART_ICONS[id]}
  />
</Section>

<GitHostSettings />

<Section title={m.files_settings_cleanup_title()}>
  <Row
    label={m.files_settings_cleanup_enabled()}
    tip={m.files_settings_cleanup_enabled_hint()}
  >
    <input
      type="checkbox"
      class="toggle toggle-primary"
      aria-label={m.files_settings_cleanup_enabled()}
      checked={prefs.cleanup}
      onchange={e => enableCleanup(e.currentTarget.checked)}
    />
  </Row>

  {#if prefs.cleanup}
    <Row
      label={m.files_settings_cleanup_hours()}
      tip={m.files_settings_cleanup_hours_tip()}
    >
      <Segmented
        bind:value={prefs.cleanupHours}
        label={m.files_settings_cleanup_hours()}
        options={CLEANUP_HOURS.map(hours => ({
          value: hours,
          label: m.files_settings_cleanup_hours_value({ hours }),
        }))}
      />
    </Row>

    <Row
      label={m.files_settings_cleanup_color()}
      tip={m.files_settings_cleanup_color_tip()}
    >
      <fieldset
        aria-label={m.files_settings_cleanup_color()}
        class="flex items-center gap-2"
      >
        {#each CLEANUP_COLORS as color (color.id)}
          {@const active = prefs.cleanupColor === color.id}
          {@const label = COLOR_LABELS[color.id]()}

          <button
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            class={[
              "size-6 cursor-pointer rounded-full",
              color.swatch,
              active
                ? [
                    "ring-2 ring-base-content/60",
                    "ring-offset-2 ring-offset-base-100",
                  ]
                : "opacity-70 hover:opacity-100",
            ]}
            onclick={() => (prefs.cleanupColor = color.id)}
          ></button>
        {/each}

        <span class="ml-2 flex">
          <CleanupBadge hours={prefs.cleanupHours} />
        </span>
      </fieldset>
    </Row>
  {/if}
</Section>

<script lang="ts">
  import { openDesktopSettings, openMainSettings } from "@atrix/core/components.ts"
  import { desktop } from "@atrix/core/platform.ts"
  import { m } from "@atrix/i18n/messages.js"
  import Icon from "@iconify/svelte"
  import { open } from "@tauri-apps/plugin-dialog"
  import Segmented from "#lib/components/kit/Segmented.svelte"
  import { toast } from "#lib/store/toast.svelte.ts"
  import BrowseAsks from "./BrowseAsks.svelte"
  import { shareError } from "./errors"
  import RemoteBrowser from "./RemoteBrowser.svelte"
  import { type Member, revokeBrowse, type Scope, setBrowseScope } from "./share"
  import { memberName, share } from "./share.svelte"

  let browsing = $state<Member | null>(null)

  const browse = $derived(share.state.browse)

  const report = (reason: unknown) => toast(shareError(reason), "error")

  const pair = () =>
    (desktop
      ? openDesktopSettings("devices")
      : openMainSettings("devices")
    ).catch(() => undefined)

  const changeScope = (scope: Scope) =>
    setBrowseScope(scope, browse.folders).catch(report)

  const addFolder = async () => {
    const picked = await open({ directory: true }).catch(() => null)

    if (typeof picked === "string" && !browse.folders.includes(picked)) {
      await setBrowseScope("folders", [...browse.folders, picked]).catch(report)
    }
  }

  const removeFolder = (folder: string) =>
    setBrowseScope(
      browse.scope,
      browse.folders.filter(known => known !== folder),
    ).catch(report)

  export const back = () => {
    if (!browsing) {
      return false
    }

    browsing = null

    return true
  }
</script>

<div class="flex flex-col gap-4">
  {#if share.problem}
    <p class="text-sm text-error">{shareError(share.problem)}</p>
  {/if}

  <BrowseAsks />

  <div class="flex flex-col gap-1">
    <span class="text-xs font-medium text-base-content/60">
      {m.files_devices_paired()}
    </span>

    {#if share.state.devices.length === 0}
      <p class="text-sm text-base-content/60">{m.files_devices_none()}</p>
    {:else}
      <ul class="flex flex-col">
        {#each share.state.devices as device (device.id)}
          <li
            class={[
              "flex items-center gap-2 rounded-field px-1 py-1",
              "hover:bg-base-content/5",
            ]}
          >
            <Icon
              icon="lucide:monitor-smartphone"
              class="size-4 shrink-0 text-base-content/60"
            />
            <span class="min-w-0 flex-1 truncate text-sm">{device.name}</span>

            <button
              type="button"
              class="btn btn-ghost btn-square btn-xs"
              aria-label={m.files_devices_browse()}
              title={m.files_devices_browse()}
              onclick={() => (browsing = device)}
            >
              <Icon icon="lucide:folder-search" class="size-3.5" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="flex flex-col gap-2">
    <span class="text-xs font-medium text-base-content/60">
      {m.files_devices_browse_scope()}
    </span>

    <Segmented
      label={m.files_devices_browse_scope()}
      value={browse.scope}
      onchange={changeScope}
      options={[
        { value: "drives", label: m.files_devices_scopes_drives() },
        { value: "home", label: m.files_devices_scopes_home() },
        { value: "folders", label: m.files_devices_scopes_folders() },
      ]}
    />

    {#if browse.scope === "folders"}
      {#if browse.folders.length === 0}
        <p class="text-sm text-base-content/60">
          {m.files_devices_no_folders()}
        </p>
      {:else}
        <ul class="flex flex-col">
          {#each browse.folders as folder (folder)}
            <li
              class={[
                "flex items-center gap-2 rounded-field px-1 py-1",
                "hover:bg-base-content/5",
              ]}
            >
              <Icon
                icon="lucide:folder"
                class="size-4 shrink-0 text-base-content/60"
              />
              <span class="min-w-0 flex-1 truncate text-sm" title={folder}>
                {folder}
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-square btn-xs hover:text-error"
                aria-label={m.files_devices_remove_folder()}
                onclick={() => removeFolder(folder)}
              >
                <Icon icon="lucide:x" class="size-3.5" />
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      <button
        type="button"
        class="btn btn-sm btn-soft justify-start"
        onclick={addFolder}
      >
        <Icon icon="lucide:folder-plus" class="size-4" />
        {m.files_devices_add_folder()}
      </button>
    {/if}

    {#if browse.always.length > 0}
      <span class="text-xs font-medium text-base-content/60">
        {m.files_devices_allowed()}
      </span>

      <ul class="flex flex-col">
        {#each browse.always as id (id)}
          <li
            class={[
              "flex items-center gap-2 rounded-field px-1 py-1",
              "hover:bg-base-content/5",
            ]}
          >
            <Icon
              icon="lucide:shield-check"
              class="size-4 shrink-0 text-base-content/60"
            />
            <span class="min-w-0 flex-1 truncate text-sm">
              {memberName(id)}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              onclick={() => revokeBrowse(id).catch(report)}
            >
              {m.files_devices_revoke()}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  {#if browsing}
    <RemoteBrowser device={browsing} onclose={() => (browsing = null)} />
  {/if}

  <div class="flex flex-col gap-2">
    <span class="text-xs font-medium text-base-content/60">
      {m.files_devices_add()}
    </span>

    <button
      type="button"
      class="btn btn-sm btn-soft justify-start"
      onclick={pair}
    >
      <Icon icon="lucide:link" class="size-4" />
      {m.files_devices_pair()}
    </button>
  </div>
</div>

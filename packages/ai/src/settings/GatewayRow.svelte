<script lang="ts">
import { gatewayIcon } from "@atrix/host/store/gateways.svelte.ts"
import type { Gateway } from "@atrix/host/store/local.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import ConfirmButton from "@atrix/ui/ConfirmButton.svelte"
import IconButton from "@atrix/ui/IconButton.svelte"
import ProviderListRow from "./ProviderListRow.svelte"

let {
  gateway,
  editing,
  browsing,
  disabled,
  onbrowse,
  onedit,
  onremove,
}: {
  gateway: Gateway
  editing: boolean
  browsing: boolean
  disabled: boolean
  onbrowse: () => void
  onedit: () => void
  onremove: () => void
} = $props()
</script>

<ProviderListRow icon={gatewayIcon(gateway)} name={gateway.name} url={gateway.baseURL} {editing}>
  <IconButton icon="lucide:list" label={m.gateway_models()} aria-pressed={browsing} onclick={onbrowse} />
  <IconButton icon="lucide:pencil" label={m.gateway_edit()} aria-pressed={editing} onclick={onedit} />
  <ConfirmButton label={m.common_delete()} {disabled} onconfirm={onremove} />
</ProviderListRow>